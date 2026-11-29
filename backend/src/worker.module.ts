import { Module } from '@nestjs/common';
import { AnonimizacionModule, AnonimizacionProcessor } from './modules/auth';
import { ColasModule } from './shared/colas/colas.module';
import { ConfigModule } from './shared/config/config.module';
import { LoggerModule } from './shared/logger/logger.module';
import { PrismaModule } from './shared/prisma/prisma.module';
import { RedisModule } from './shared/redis/redis.module';
import { SaludWorkerServidor } from './shared/salud/salud-worker.servidor';

/**
 * Módulo raíz del worker (research R-10): solo carga lo necesario para procesar las colas.
 * Los procesadores de las colas se registran **solo** aquí: la API encola, el worker procesa.
 */
@Module({
  imports: [
    ConfigModule,
    LoggerModule,
    PrismaModule,
    RedisModule,
    ColasModule,
    AnonimizacionModule,
  ],
  providers: [SaludWorkerServidor, AnonimizacionProcessor],
})
export class WorkerModule {}
