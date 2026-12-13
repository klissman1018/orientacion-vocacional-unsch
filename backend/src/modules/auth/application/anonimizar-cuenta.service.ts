import { Injectable, Logger } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { planDeAnonimizacion } from '../domain/anonimizacion';
import { RefreshTokensRepository } from '../infrastructure/refresh-tokens.repository';
import { AuditoriaService } from './auditoria.service';

const DIA_MS = 24 * 60 * 60 * 1000;

interface CuentaPorAnonimizar {
  id: string;
  universidadId: string;
}

/**
 * Anonimización de las cuentas cuyo periodo de gracia venció (FR-031b, FR-032, research R-11).
 * Cada cuenta se anonimiza en su propia transacción, con la fila bloqueada `FOR UPDATE SKIP
 * LOCKED`: dos ejecuciones simultáneas (o una cancelación en curso) nunca procesan la misma
 * cuenta dos veces. Todo es idempotente: repetirlo no cambia nada.
 */
@Injectable()
export class AnonimizarCuentaService {
  private readonly logger = new Logger(AnonimizarCuentaService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditoria: AuditoriaService,
    private readonly refreshTokens: RefreshTokensRepository,
  ) {}

  /** Anonimiza todas las cuentas vencidas, en lotes de `lote`. Devuelve cuántas procesó. */
  async anonimizarVencidas(lote = 100): Promise<number> {
    let total = 0;
    for (;;) {
      let enLote = 0;
      while (enLote < lote && (await this.anonimizarSiguiente())) enLote += 1;
      total += enLote;
      if (enLote > 0) this.logger.log(`Lote de anonimización: ${enLote} cuentas.`);
      if (enLote < lote) return total;
    }
  }

  /** Anonimiza una cuenta solo si sigue `pendiente_eliminacion` y su plazo venció. */
  async anonimizarSiVencida(usuarioId: string): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const [cuenta] = await tx.$queryRaw<CuentaPorAnonimizar[]>`
        SELECT id, universidad_id AS "universidadId" FROM usuarios
        WHERE id = ${usuarioId}::uuid
          AND estado = 'pendiente_eliminacion' AND anonimizar_desde <= now()
        FOR UPDATE SKIP LOCKED`;
      if (!cuenta) return false;
      await this.anonimizar(tx, cuenta);
      return true;
    });
  }

  /** Borra los refresh tokens vencidos hace más de 1 día. Devuelve cuántos borró. */
  limpiarTokensVencidos(ahora = new Date()): Promise<number> {
    return this.refreshTokens.borrarVencidos(new Date(ahora.getTime() - DIA_MS));
  }

  /** Toma la siguiente cuenta vencida que nadie más tenga bloqueada y la anonimiza. */
  private anonimizarSiguiente(): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const [cuenta] = await tx.$queryRaw<CuentaPorAnonimizar[]>`
        SELECT id, universidad_id AS "universidadId" FROM usuarios
        WHERE estado = 'pendiente_eliminacion' AND anonimizar_desde <= now()
        ORDER BY anonimizar_desde, id
        LIMIT 1
        FOR UPDATE SKIP LOCKED`;
      if (!cuenta) return false;
      await this.anonimizar(tx, cuenta);
      return true;
    });
  }

  private async anonimizar(
    tx: Prisma.TransactionClient,
    { id, universidadId }: CuentaPorAnonimizar,
  ): Promise<void> {
    const plan = planDeAnonimizacion(new Date());
    await tx.usuario.update({ where: { id }, data: plan.usuario });
    await tx.perfil.updateMany({ where: { usuarioId: id }, data: plan.perfil });
    await tx.consentimiento.updateMany({ where: { usuarioId: id }, data: plan.consentimiento });
    await tx.refreshToken.deleteMany({ where: { usuarioId: id } });
    // F05b (FR-013): el resultado del test vocacional se borra por completo.
    await tx.resultadoTest.deleteMany({ where: { usuarioId: id } });
    await tx.auditoria.updateMany({ where: { usuarioId: id }, data: plan.auditoria });
    // Fuera de una petición no hay IP: la fila nueva también queda sin ella.
    await this.auditoria.registrar('cuenta_anonimizada', { usuarioId: id, universidadId }, tx);
  }
}
