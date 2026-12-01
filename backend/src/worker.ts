import './instrument';
import 'reflect-metadata';
import { Logger as LoggerNest } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Logger } from 'nestjs-pino';
import { crearSalidaPorReposo, ReposoWorker } from './shared/colas/reposo-worker';
import { Configuracion } from './shared/config/configuracion';
import { WorkerModule } from './worker.module';

/** Worker BullMQ: contexto de Nest sin servidor HTTP de la API, más un `/health` mínimo. */
async function bootstrap(): Promise<void> {
  const app = await NestFactory.createApplicationContext(WorkerModule, { bufferLogs: true });
  app.useLogger(app.get(Logger));
  app.enableShutdownHooks();
  // Solo con WORKER_REPOSO_MIN (staging): tras ese tiempo sin trabajos, cierra y sale con 0.
  app.get(ReposoWorker).alAgotarse(crearSalidaPorReposo(app));
  await app.init();
  new LoggerNest('Arranque').log(
    `Worker iniciado · versión ${app.get(Configuracion).APP_VERSION ?? 'local'}`,
  );
}

bootstrap().catch((error: unknown) => {
  console.error('No se pudo iniciar el worker:', error);
  process.exit(1);
});
