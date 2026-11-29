import { randomBytes } from 'node:crypto';
import { setTimeout as esperar } from 'node:timers/promises';
import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import bcrypt from 'bcrypt';
import { Configuracion } from '../../../shared/config/configuracion';
import { CodigoError } from '../../../shared/errores/codigos';
import { ProblemaException } from '../../../shared/errores/problema.exception';
import { completarContexto, obtenerContexto } from '../../../shared/tenant/contexto-peticion';
import { ipValida } from '../../../shared/tenant/ip';
import { normalizarCorreo } from '../domain/correo';
import { hashCorreo, IntentosStore } from '../infrastructure/intentos.store';
import { UsuariosRepository } from '../infrastructure/usuarios.repository';
import { AuditoriaService } from './auditoria.service';
import { type SesionAbierta, type SesionRestringida, SesionService } from './sesion.service';

export interface DatosLogin {
  email: string;
  password: string;
}

/** Clave de los contadores cuando no se conoce la IP (no debería pasar detrás del proxy). */
const IP_DESCONOCIDA = 'desconocida';

/**
 * Inicio de sesión (US2, FR-011, FR-012 y FR-015). El mensaje y el tiempo de respuesta son los
 * mismos para un correo inexistente y para una contraseña incorrecta (research R-02).
 */
@Injectable()
export class IniciarSesionService implements OnModuleInit {
  private readonly logger = new Logger(IniciarSesionService.name);
  /** Hash ficticio con el mismo costo, para comparar cuando el correo no existe. */
  private hashFicticio: Promise<string> | undefined;

  constructor(
    private readonly config: Configuracion,
    private readonly usuarios: UsuariosRepository,
    private readonly intentos: IntentosStore,
    private readonly auditoria: AuditoriaService,
    private readonly sesiones: SesionService,
  ) {}

  onModuleInit(): void {
    this.obtenerHashFicticio();
  }

  private obtenerHashFicticio(): Promise<string> {
    this.hashFicticio ??= bcrypt.hash(randomBytes(16).toString('hex'), this.config.BCRYPT_COST);
    return this.hashFicticio;
  }

  async iniciarSesion(
    datos: DatosLogin,
    userAgent?: string | null,
  ): Promise<SesionAbierta | SesionRestringida> {
    const email = normalizarCorreo(datos.email);
    const eh = hashCorreo(email);
    const ip = ipValida(obtenerContexto().ip) ?? IP_DESCONOCIDA;

    // 1. Límites antes de mirar la contraseña. El retraso por ataque masivo no bloquea el
    //    event loop y se aplica a cualquier respuesta, también a la de un bloqueo.
    const { bloqueadoSeg, retrasoMs } = await this.intentos.consultar(eh, ip);
    if (retrasoMs > 0) await esperar(retrasoMs);
    if (bloqueadoSeg > 0) {
      throw new ProblemaException(CodigoError.CuentaBloqueadaTemporalmente, {
        retryAfter: bloqueadoSeg,
      });
    }

    // 2. Siempre un bcrypt.compare, exista o no la cuenta.
    const usuario = await this.usuarios.buscarPorEmail(email);
    const utilizable =
      usuario !== null && usuario.estado !== 'anonimizada' && !!usuario.passwordHash;
    const hash = utilizable ? usuario.passwordHash! : await this.obtenerHashFicticio();
    const coincide = await bcrypt.compare(datos.password, hash);

    if (!utilizable || !coincide) {
      await this.registrarFallo(eh, ip, utilizable ? usuario : null);
      throw new ProblemaException(CodigoError.CredencialesInvalidas);
    }

    // 3. Credenciales correctas: el estado de la cuenta decide.
    if (usuario.estado === 'suspendida') throw new ProblemaException(CodigoError.CuentaSuspendida);
    const pendienteEliminacion = usuario.estado === 'pendiente_eliminacion';
    if (usuario.estado !== 'activa' && !pendienteEliminacion) {
      throw new ProblemaException(CodigoError.SinPermiso);
    }

    await this.intentos.registrarExito(eh, ip);
    completarContexto({ usuarioId: usuario.id, universidadId: usuario.universidadId });
    await this.usuarios.registrarAcceso(usuario.id);
    await this.auditoria.registrar('login_exitoso', {
      usuarioId: usuario.id,
      universidadId: usuario.universidadId,
      ...(pendienteEliminacion ? { cambios: { scope: 'cancelar_eliminacion' } } : {}),
    });
    // Cuenta por eliminar: solo un token para cancelar la eliminación, sin refresh ni cookie
    // (FR-016, FR-031a).
    if (pendienteEliminacion) return this.sesiones.abrirSesionRestringida(usuario.id);
    return this.sesiones.abrirSesion(usuario.id, userAgent);
  }

  private async registrarFallo(
    eh: string,
    ip: string,
    usuario: { id: string; universidadId: string } | null,
  ): Promise<void> {
    const resultado = await this.intentos.registrarFallo(eh, ip);
    const actor = { usuarioId: usuario?.id ?? null, universidadId: usuario?.universidadId ?? null };

    await this.auditoria.registrar('login_fallido', actor);
    for (const motivo of resultado.bloqueosNuevos) {
      await this.auditoria.registrar('login_bloqueado', { ...actor, cambios: { motivo } });
    }
    if (resultado.alertaNueva) {
      this.logger.warn(
        `Intentos masivos de inicio de sesión contra un correo (emailHash=${eh}, fallos=${resultado.fallosEmail}).`,
      );
      await this.auditoria.registrar('alerta_intentos_masivos', {
        ...actor,
        cambios: { emailHash: eh, fallosUltimaHora: resultado.fallosEmail },
      });
    }
  }
}
