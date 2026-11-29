/**
 * Límites de intentos fallidos de inicio de sesión (research R-06, FR-015). Función pura: los
 * contadores viven en Redis (`IntentosStore`) y aquí solo se decide qué hacer con ellos.
 *
 * 1. Correo + IP: 5 fallos → bloqueo de 15 min de esa pareja.
 * 2. IP sobre cualquier correo: 20 fallos → bloqueo de 15 min de esa IP.
 * 3. Correo desde todas las IP: 50 fallos en 1 hora → retraso de 2 s y alerta, **nunca** bloqueo,
 *    para que un atacante desde otra IP no pueda dejar fuera al titular.
 */

export interface ConfigIntentos {
  /** `LOGIN_PAR_MAX` (5). */
  parMax: number;
  /** `LOGIN_IP_MAX` (20). */
  ipMax: number;
  /** `LOGIN_EMAIL_MAX_HORA` (50). */
  emailMaxHora: number;
  /** `LOGIN_BLOQUEO_SEG` (900). */
  bloqueoSeg: number;
  /** `LOGIN_RETRASO_MS` (2000). */
  retrasoMs: number;
}

export interface EstadoIntentos {
  /** Fallos de la pareja correo + IP en la ventana de 15 min. */
  falloPar: number;
  /** Fallos de la IP con cualquier correo en la ventana de 15 min. */
  falloIp: number;
  /** Fallos del correo desde todas las IP en la ventana de 1 hora. */
  falloEmail: number;
  /** Segundos que le quedan al bloqueo de la pareja, o `null` si no hay. */
  bloqueoPar: number | null;
  /** Segundos que le quedan al bloqueo de la IP, o `null` si no hay. */
  bloqueoIp: number | null;
}

export interface DecisionIntentos {
  bloqueado: boolean;
  /** Segundos para `Retry-After` (0 si no hay bloqueo). */
  retryAfterSeg: number;
  /** Espera antes de responder por un ataque masivo al correo (0 si no hay). */
  retrasoMs: number;
  /** El correo superó el umbral de fallos desde todas las IP. */
  alerta: boolean;
}

export const SIN_FALLOS: EstadoIntentos = {
  falloPar: 0,
  falloIp: 0,
  falloEmail: 0,
  bloqueoPar: null,
  bloqueoIp: null,
};

export function decidir(estado: EstadoIntentos, config: ConfigIntentos): DecisionIntentos {
  let retryAfterSeg = Math.max(estado.bloqueoPar ?? 0, estado.bloqueoIp ?? 0, 0);
  // Umbral alcanzado sin el bloqueo guardado todavía (o justo al crearlo): bloqueo completo.
  if (retryAfterSeg === 0 && (estado.falloPar >= config.parMax || estado.falloIp >= config.ipMax)) {
    retryAfterSeg = config.bloqueoSeg;
  }
  const alerta = estado.falloEmail >= config.emailMaxHora;

  return {
    bloqueado: retryAfterSeg > 0,
    retryAfterSeg: Math.ceil(retryAfterSeg),
    retrasoMs: alerta ? config.retrasoMs : 0,
    alerta,
  };
}

/**
 * Estado tras un inicio de sesión exitoso: se borra la pareja (contador y bloqueo) y se resta
 * su aporte al contador de la IP. El contador por correo se conserva, para que un ataque en
 * curso siga detectándose; tampoco se quita un bloqueo de la IP.
 */
export function trasExito(estado: EstadoIntentos): EstadoIntentos {
  return {
    ...estado,
    falloPar: 0,
    bloqueoPar: null,
    falloIp: Math.max(0, estado.falloIp - estado.falloPar),
  };
}
