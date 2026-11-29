import './instrument';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { configurarApp } from './configurar-app';
import { Configuracion } from './shared/config/configuracion';

/** API REST: helmet, CORS, cookies, `/api/v1`, Swagger y verificación de rutas (configurar-app). */
async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true });
  configurarApp(app);
  await app.listen(app.get(Configuracion).PORT);
}

bootstrap().catch((error: unknown) => {
  console.error('No se pudo iniciar la API:', error);
  process.exit(1);
});
