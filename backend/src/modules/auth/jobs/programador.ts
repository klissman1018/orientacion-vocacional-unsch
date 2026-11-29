import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { COLAS, OPCIONES_REINTENTO, TRABAJOS_CUENTAS } from '../../../shared/colas/colas.module';

/** Todos los días a las 03:00 de Lima (contracts/worker-jobs.md). */
export const PATRON_ANONIMIZACION = '0 3 * * *';
export const ZONA_ANONIMIZACION = 'America/Lima';

/**
 * Registra al arrancar la API el *job scheduler* `anonimizar-cuentas-vencidas`. `upsert` es
 * idempotente: varias réplicas o reinicios dejan un solo programador.
 */
@Injectable()
export class ProgramadorAnonimizacion implements OnApplicationBootstrap {
  private readonly logger = new Logger(ProgramadorAnonimizacion.name);

  constructor(@InjectQueue(COLAS.cuentas) private readonly cola: Queue) {}

  async onApplicationBootstrap(): Promise<void> {
    try {
      await this.cola.upsertJobScheduler(
        TRABAJOS_CUENTAS.anonimizarVencidas,
        { pattern: PATRON_ANONIMIZACION, tz: ZONA_ANONIMIZACION },
        { name: TRABAJOS_CUENTAS.anonimizarVencidas, data: {}, opts: OPCIONES_REINTENTO },
      );
    } catch (error) {
      // La API sigue arrancando; el próximo arranque lo vuelve a intentar.
      this.logger.error(`No se pudo registrar el programador de anonimización: ${String(error)}`);
    }
  }
}
