import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Configuracion } from '../../../shared/config/configuracion';
import { RedisService } from '../../../shared/redis/redis.service';
import { type ConfigIntentos, decidir } from '../domain/politica-intentos';

/** Ventana de los contadores del par y de la IP (15 min). */
const VENTANA_CORTA_SEG = 900;
/** Ventana del contador por correo y de la alerta (1 hora). */
const VENTANA_CORREO_SEG = 3600;

/** El correo nunca llega a Redis: solo su SHA-256 (`{eh}`), que no identifica a nadie. */
export const hashCorreo = (emailNormalizado: string): string =>
  createHash('sha256').update(emailNormalizado, 'utf8').digest('hex');

export const CLAVES_INTENTOS = {
  falloPar: (eh: string, ip: string) => `login:fail:par:${eh}:${ip}`,
  falloIp: (ip: string) => `login:fail:ip:${ip}`,
  falloEmail: (eh: string) => `login:fail:email:${eh}`,
  bloqueoPar: (eh: string, ip: string) => `login:lock:par:${eh}:${ip}`,
  bloqueoIp: (ip: string) => `login:lock:ip:${ip}`,
  alerta: (eh: string) => `login:alerta:${eh}`,
};

/**
 * Suma un fallo a los tres contadores (con `EXPIRE` en el primero) y crea los bloqueos y la
 * alerta al llegar a cada umbral, todo en una sola operación atómica. Un bloqueo guarda el
 * instante en que vence (ms), para calcular `Retry-After` con un solo `MGET`.
 * Devuelve `{ fallosPar, fallosIp, fallosEmail, bloqueoNuevo, alertaNueva }`.
 */
const SCRIPT_REGISTRAR_FALLO = `
local par = redis.call('INCR', KEYS[1])
if par == 1 then redis.call('EXPIRE', KEYS[1], ARGV[5]) end
local ip = redis.call('INCR', KEYS[2])
if ip == 1 then redis.call('EXPIRE', KEYS[2], ARGV[5]) end
local email = redis.call('INCR', KEYS[3])
if email == 1 then redis.call('EXPIRE', KEYS[3], ARGV[6]) end

local hasta = tostring(tonumber(ARGV[7]) + tonumber(ARGV[4]) * 1000)
local bloqueoNuevo = 0
if par >= tonumber(ARGV[1]) and redis.call('SET', KEYS[4], hasta, 'EX', ARGV[4], 'NX') then
  bloqueoNuevo = 1
end
if ip >= tonumber(ARGV[2]) and redis.call('SET', KEYS[5], hasta, 'EX', ARGV[4], 'NX') then
  bloqueoNuevo = bloqueoNuevo + 2
end
local alertaNueva = 0
if email >= tonumber(ARGV[3]) and redis.call('SET', KEYS[6], '1', 'EX', ARGV[6], 'NX') then
  alertaNueva = 1
end
return { par, ip, email, bloqueoNuevo, alertaNueva }
`;

/**
 * Borra el contador y el bloqueo del par y resta su aporte al contador de la IP. No toca el
 * contador por correo ni el bloqueo de la IP.
 */
const SCRIPT_REGISTRAR_EXITO = `
local par = tonumber(redis.call('GET', KEYS[1]) or '0')
redis.call('DEL', KEYS[1], KEYS[2])
if par > 0 and redis.call('EXISTS', KEYS[3]) == 1 then
  if redis.call('DECRBY', KEYS[3], par) <= 0 then redis.call('DEL', KEYS[3]) end
end
return par
`;

export type MotivoBloqueo = 'par' | 'ip';

export interface ResultadoFallo {
  fallosEmail: number;
  /** Bloqueos creados por este fallo (para auditar `login_bloqueado` una sola vez). */
  bloqueosNuevos: MotivoBloqueo[];
  /** Es el fallo que superó el umbral por correo en esta hora (alerta, una sola vez). */
  alertaNueva: boolean;
}

export interface ConsultaIntentos {
  /** Segundos de bloqueo restantes (0 = puede intentar). */
  bloqueadoSeg: number;
  /** Espera antes de responder (ataque masivo a ese correo). */
  retrasoMs: number;
}

const segundosRestantes = (hastaMs: string | null, ahoraMs: number): number | null => {
  if (hastaMs === null) return null;
  const restante = Math.ceil((Number(hastaMs) - ahoraMs) / 1000);
  return Number.isFinite(restante) && restante > 0 ? restante : null;
};

/**
 * Contadores de intentos fallidos en Redis, compartidos entre réplicas (research R-06). El
 * bloqueo es por par o por IP y **nunca solo por correo**.
 */
@Injectable()
export class IntentosStore {
  constructor(
    private readonly redis: RedisService,
    private readonly config: Configuracion,
  ) {}

  /** Solo con `NODE_ENV=loadtest` (k6 entra muchas veces con el mismo usuario). */
  private get desactivado(): boolean {
    return this.config.LOGIN_LOCK_DISABLED && this.config.NODE_ENV === 'loadtest';
  }

  private get umbrales(): ConfigIntentos {
    return {
      parMax: this.config.LOGIN_PAR_MAX,
      ipMax: this.config.LOGIN_IP_MAX,
      emailMaxHora: this.config.LOGIN_EMAIL_MAX_HORA,
      bloqueoSeg: this.config.LOGIN_BLOQUEO_SEG,
      retrasoMs: this.config.LOGIN_RETRASO_MS,
    };
  }

  /** Un solo `MGET` antes de comprobar la contraseña. */
  async consultar(eh: string, ip: string, ahoraMs = Date.now()): Promise<ConsultaIntentos> {
    if (this.desactivado) return { bloqueadoSeg: 0, retrasoMs: 0 };
    const [falloPar, falloIp, falloEmail, bloqueoPar, bloqueoIp] = await this.redis.cliente.mget(
      CLAVES_INTENTOS.falloPar(eh, ip),
      CLAVES_INTENTOS.falloIp(ip),
      CLAVES_INTENTOS.falloEmail(eh),
      CLAVES_INTENTOS.bloqueoPar(eh, ip),
      CLAVES_INTENTOS.bloqueoIp(ip),
    );
    const decision = decidir(
      {
        falloPar: Number(falloPar ?? 0),
        falloIp: Number(falloIp ?? 0),
        falloEmail: Number(falloEmail ?? 0),
        bloqueoPar: segundosRestantes(bloqueoPar, ahoraMs),
        bloqueoIp: segundosRestantes(bloqueoIp, ahoraMs),
      },
      this.umbrales,
    );
    return { bloqueadoSeg: decision.retryAfterSeg, retrasoMs: decision.retrasoMs };
  }

  async registrarFallo(eh: string, ip: string, ahoraMs = Date.now()): Promise<ResultadoFallo> {
    if (this.desactivado) return { fallosEmail: 0, bloqueosNuevos: [], alertaNueva: false };
    const u = this.umbrales;
    const resultado = (await this.redis.cliente.eval(
      SCRIPT_REGISTRAR_FALLO,
      6,
      CLAVES_INTENTOS.falloPar(eh, ip),
      CLAVES_INTENTOS.falloIp(ip),
      CLAVES_INTENTOS.falloEmail(eh),
      CLAVES_INTENTOS.bloqueoPar(eh, ip),
      CLAVES_INTENTOS.bloqueoIp(ip),
      CLAVES_INTENTOS.alerta(eh),
      u.parMax,
      u.ipMax,
      u.emailMaxHora,
      u.bloqueoSeg,
      VENTANA_CORTA_SEG,
      VENTANA_CORREO_SEG,
      ahoraMs,
    )) as [number, number, number, number, number];

    const [, , fallosEmail, bloqueos, alerta] = resultado;
    const bloqueosNuevos: MotivoBloqueo[] = [];
    if (bloqueos & 1) bloqueosNuevos.push('par');
    if (bloqueos & 2) bloqueosNuevos.push('ip');
    return { fallosEmail, bloqueosNuevos, alertaNueva: alerta === 1 };
  }

  async registrarExito(eh: string, ip: string): Promise<void> {
    if (this.desactivado) return;
    await this.redis.cliente.eval(
      SCRIPT_REGISTRAR_EXITO,
      3,
      CLAVES_INTENTOS.falloPar(eh, ip),
      CLAVES_INTENTOS.bloqueoPar(eh, ip),
      CLAVES_INTENTOS.falloIp(ip),
    );
  }
}
