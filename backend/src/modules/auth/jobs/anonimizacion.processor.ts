import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import { COLAS, TRABAJOS_CUENTAS } from '../../../shared/colas/colas.module';
import { errorSeguro } from '../../../shared/errores/error-seguro';
import { AnonimizarCuentaService } from '../application/anonimizar-cuenta.service';

export interface DatosAnonimizarCuenta {
  usuarioId: string;
}

/**
 * Cola `cuentas` (contracts/worker-jobs.md). Solo lo registra el worker. Los reintentos (5, con
 * *backoff* exponencial) van en las opciones de cada trabajo; un error aquí hace que BullMQ lo
 * reintente y se registra en el log con el `jobId`.
 */
@Processor(COLAS.cuentas)
export class AnonimizacionProcessor extends WorkerHost {
  private readonly logger = new Logger(AnonimizacionProcessor.name);

  constructor(private readonly servicio: AnonimizarCuentaService) {
    super();
  }

  async process(job: Job): Promise<unknown> {
    try {
      return await this.ejecutar(job);
    } catch (error) {
      // Un error de Prisma trae los datos de la cuenta en el mensaje: ni el log ni el
      // `failedReason` que BullMQ guarda en Redis deben tenerlos (T165).
      const seguro = errorSeguro(error);
      this.logger.error(
        `Falló el trabajo ${job.name} (jobId=${job.id ?? '?'}): ${String(seguro)}`,
        seguro instanceof Error ? seguro.stack : undefined,
      );
      throw seguro;
    }
  }

  private async ejecutar(job: Job): Promise<unknown> {
    switch (job.name) {
      case TRABAJOS_CUENTAS.anonimizarVencidas: {
        const cuentas = await this.servicio.anonimizarVencidas();
        const tokens = await this.servicio.limpiarTokensVencidos();
        this.logger.log(
          `Anonimización diaria (jobId=${job.id ?? '?'}): ${cuentas} cuentas anonimizadas, ${tokens} refresh tokens vencidos borrados.`,
        );
        return { cuentas, tokens };
      }
      case TRABAJOS_CUENTAS.anonimizarCuenta: {
        const { usuarioId } = job.data as DatosAnonimizarCuenta;
        const anonimizada = await this.servicio.anonimizarSiVencida(usuarioId);
        this.logger.log(
          `Anonimización de una cuenta (jobId=${job.id ?? '?'}): ${anonimizada ? 1 : 0} cuentas anonimizadas.`,
        );
        return { cuentas: anonimizada ? 1 : 0 };
      }
      default:
        throw new Error(`Trabajo desconocido en la cola ${COLAS.cuentas}: ${job.name}`);
    }
  }
}
