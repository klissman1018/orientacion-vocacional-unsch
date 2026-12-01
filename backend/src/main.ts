import './instrument';
import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { configurarApp } from './configurar-app';
import { Configuracion } from './shared/config/configuracion';

/** API REST: helmet, CORS, cookies, `/api/v1`, Swagger y verificación de rutas (configurar-app). */
async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true });
  configurarApp(app);
  const config = app.get(Configuracion);
  await app.listen(config.PORT);
  new Logger('Arranque').log(
    `API escuchando en el puerto ${config.PORT} · versión ${config.APP_VERSION ?? 'local'}`,
  );
}

bootstrap().catch((error: unknown) => {
  console.error('No se pudo iniciar la API:', error);
  process.exit(1);
});
