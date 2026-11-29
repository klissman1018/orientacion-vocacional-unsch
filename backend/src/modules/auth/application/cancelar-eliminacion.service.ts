import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import type { Queue } from 'bullmq';
import type { UsuarioActualDto } from '../../../shared/auth/tipos';
import { COLAS, jobIdAnonimizacion } from '../../../shared/colas/colas.module';
import { CodigoError } from '../../../shared/errores/codigos';
import { ProblemaException } from '../../../shared/errores/problema.exception';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { RevocacionStore } from '../infrastructure/revocacion.store';
import { UsuariosRepository } from '../infrastructure/usuarios.repository';
import { AuditoriaService } from './auditoria.service';
import { type SesionAbierta, SesionService } from './sesion.service';

/**
 * `POST /cuenta/eliminacion/cancelar` (FR-031a): con el token restringido del inicio de sesión,
 * la cuenta vuelve a `activa` con todos sus datos y recibe una sesión normal.
 */
@Injectable()
export class CancelarEliminacionService {
  private readonly logger = new Logger(CancelarEliminacionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly usuarios: UsuariosRepository,
    private readonly revocacion: RevocacionStore,
    private readonly auditoria: AuditoriaService,
    private readonly sesiones: SesionService,
    @InjectQueue(COLAS.cuentas) private readonly cola: Queue,
  ) {}

  async cancelar(actor: UsuarioActualDto, userAgent?: string | null): Promise<SesionAbierta> {
    await this.prisma.$transaction(async (tx) => {
      // Con la fila bloqueada: si el worker la anonimizó un instante antes, aquí ya no está
      // pendiente y no se hace nada.
      const fila = await this.usuarios.bloquearPorId(tx, actor.sub);
      if (fila?.estado !== 'pendiente_eliminacion') {
        throw new ProblemaException(CodigoError.EliminacionNoPendiente);
      }
      await this.usuarios.cancelarEliminacion(tx, fila.id);
      await this.auditoria.registrar(
        'eliminacion_cancelada',
        { usuarioId: fila.id, universidadId: fila.universidadId },
        tx,
      );
    });

    await this.quitarTrabajo(actor.sub);
    // El token restringido ya no hace falta: desde aquí se usa la sesión normal.
    await this.revocacion.revocarSesion(actor.sid);
    return this.sesiones.abrirSesion(actor.sub, userAgent);
  }

  /** Si no se pudiera quitar, el trabajo no hace nada: la cuenta ya no está pendiente. */
  private async quitarTrabajo(usuarioId: string): Promise<void> {
    const jobId = jobIdAnonimizacion(usuarioId);
    try {
      await this.cola.remove(jobId);
    } catch (error) {
      this.logger.warn(`No se pudo quitar el trabajo ${jobId}: ${String(error)}`);
    }
  }
}
