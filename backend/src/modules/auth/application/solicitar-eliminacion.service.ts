import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import bcrypt from 'bcrypt';
import type { Queue } from 'bullmq';
import type { UsuarioActualDto } from '../../../shared/auth/tipos';
import {
  COLAS,
  jobIdAnonimizacion,
  OPCIONES_REINTENTO,
  TRABAJOS_CUENTAS,
} from '../../../shared/colas/colas.module';
import { Configuracion } from '../../../shared/config/configuracion';
import { CodigoError } from '../../../shared/errores/codigos';
import { ProblemaException } from '../../../shared/errores/problema.exception';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { fechaAnonimizacion } from '../domain/anonimizacion';
import { transicionar } from '../domain/cuenta';
import { motivoParaNoEliminar } from '../domain/politica-administradores';
import { RefreshTokensRepository } from '../infrastructure/refresh-tokens.repository';
import { RevocacionStore } from '../infrastructure/revocacion.store';
import { UsuariosRepository } from '../infrastructure/usuarios.repository';
import { AuditoriaService } from './auditoria.service';

/**
 * `POST /cuenta/eliminacion` (FR-030, FR-031): confirma con la contraseña, pasa la cuenta a
 * `pendiente_eliminacion`, cierra todas sus sesiones y programa la anonimización al vencer el
 * periodo de gracia.
 */
@Injectable()
export class SolicitarEliminacionService {
  private readonly logger = new Logger(SolicitarEliminacionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: Configuracion,
    private readonly usuarios: UsuariosRepository,
    private readonly refreshTokens: RefreshTokensRepository,
    private readonly revocacion: RevocacionStore,
    private readonly auditoria: AuditoriaService,
    @InjectQueue(COLAS.cuentas) private readonly cola: Queue,
  ) {}

  async solicitar(
    actor: UsuarioActualDto,
    password: string,
  ): Promise<{ fechaAnonimizacion: Date }> {
    const usuario = await this.usuarios.buscarPorId(actor.sub);
    if (!usuario?.passwordHash || usuario.estado === 'anonimizada') {
      throw new ProblemaException(CodigoError.SesionInvalida);
    }
    if (!(await bcrypt.compare(password, usuario.passwordHash))) {
      throw new ProblemaException(CodigoError.PasswordActualIncorrecta);
    }

    const ahora = new Date();
    const anonimizarDesde = fechaAnonimizacion(ahora, this.config.GRACIA_ELIMINACION_DIAS);

    const familias = await this.prisma.$transaction(async (tx) => {
      // Un administrador bloquea primero a los administradores activos (como al suspender):
      // dos solicitudes simultáneas no pueden dejar a la universidad sin ninguno.
      const administradores =
        usuario.rol === 'administrador'
          ? await this.usuarios.bloquearAdministradoresActivos(tx, usuario.universidadId)
          : [];
      const fila = await this.usuarios.bloquearPorId(tx, usuario.id);
      if (!fila) throw new ProblemaException(CodigoError.SesionInvalida);

      if (
        motivoParaNoEliminar({ objetivo: fila, administradoresActivos: administradores.length })
      ) {
        throw new ProblemaException(CodigoError.UltimoAdministrador);
      }
      if (transicionar(fila.estado, 'solicitarEliminacion') !== 'pendiente_eliminacion') {
        throw new ProblemaException(CodigoError.TransicionEstadoInvalida);
      }

      await this.usuarios.marcarPendienteEliminacion(tx, fila.id, ahora, anonimizarDesde);
      const revocadas = await this.refreshTokens.revocarTodasDelUsuario(
        fila.id,
        'eliminacion',
        undefined,
        tx,
      );
      await this.auditoria.registrar(
        'eliminacion_solicitada',
        {
          usuarioId: fila.id,
          universidadId: fila.universidadId,
          cambios: {
            fechaAnonimizacion: anonimizarDesde.toISOString(),
            sesionesRevocadas: revocadas.length,
          },
        },
        tx,
      );
      return revocadas;
    });

    // Los access tokens vigentes dejan de servir al instante: por sesión y por usuario.
    await this.revocacion.revocarSesiones([...new Set([...familias, actor.sid])]);
    await this.revocacion.revocarUsuarioDesde(usuario.id);
    await this.programarAnonimizacion(usuario.id, anonimizarDesde.getTime() - ahora.getTime());

    return { fechaAnonimizacion: anonimizarDesde };
  }

  /**
   * Trabajo retrasado que anonimiza la cuenta al vencer el plazo. Si Redis falla, la solicitud
   * sigue siendo válida: el trabajo diario `anonimizar-cuentas-vencidas` la procesa igual.
   */
  private async programarAnonimizacion(usuarioId: string, delay: number): Promise<void> {
    const jobId = jobIdAnonimizacion(usuarioId);
    try {
      // Un trabajo anterior con el mismo id (de una solicitud ya cancelada) impediría encolarlo.
      await this.cola.remove(jobId);
      await this.cola.add(
        TRABAJOS_CUENTAS.anonimizarCuenta,
        { usuarioId },
        { jobId, delay, ...OPCIONES_REINTENTO },
      );
    } catch (error) {
      this.logger.error(
        `No se pudo programar la anonimización (jobId=${jobId}); la procesará el trabajo diario: ${String(error)}`,
      );
    }
  }
}
