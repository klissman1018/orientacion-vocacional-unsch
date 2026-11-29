import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { Configuracion } from '../config/configuracion';
import { estrategiaReconexion, opcionesDesdeUrl } from '../redis/opciones-redis';

/** Nombres de las colas BullMQ (contracts/worker-jobs.md). */
export const COLAS = {
  cuentas: 'cuentas',
} as const;

/** Trabajos de la cola `cuentas`. */
export const TRABAJOS_CUENTAS = {
  anonimizarVencidas: 'anonimizar-cuentas-vencidas',
  anonimizarCuenta: 'anonimizar-cuenta',
} as const;

/**
 * `jobId` del trabajo retrasado que anonimiza una cuenta. BullMQ 5 no admite un `:` suelto en
 * los ids propios ("Custom Id cannot contain :"), por eso es `anonimizar-{id}` y no
 * `anonimizar:{id}`.
 */
export const jobIdAnonimizacion = (usuarioId: string): string => `anonimizar-${usuarioId}`;

/** 5 reintentos con *backoff* exponencial desde 30 s (contracts/worker-jobs.md). */
export const OPCIONES_REINTENTO = {
  attempts: 5,
  backoff: { type: 'exponential', delay: 30_000 },
} as const;

/**
 * Conexión de BullMQ a Redis y registro de las colas. Lo importan la API (para encolar) y el
 * worker (para procesar). BullMQ exige `maxRetriesPerRequest: null` en su conexión.
 */
@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [Configuracion],
      useFactory: (config: Configuracion) => ({
        connection: {
          ...opcionesDesdeUrl(config.REDIS_URL),
          maxRetriesPerRequest: null,
          retryStrategy: estrategiaReconexion,
        },
      }),
    }),
    BullModule.registerQueue({
      name: COLAS.cuentas,
      defaultJobOptions: { removeOnComplete: 1000, removeOnFail: 5000 },
    }),
  ],
  exports: [BullModule],
})
export class ColasModule {}
