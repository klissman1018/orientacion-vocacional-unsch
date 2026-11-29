import type { Type } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { AppModule } from '../../src/app.module';
import { configurarApp } from '../../src/configurar-app';
import { PrismaService } from '../../src/shared/prisma/prisma.service';
import { RedisService } from '../../src/shared/redis/redis.service';
import { prepararEntornoPruebas } from '../setup-integracion';

export interface AppDePrueba {
  app: NestExpressApplication;
  prisma: PrismaService;
  redis: RedisService;
  /** Servidor HTTP para Supertest: `request(servidor)`. */
  servidor: ReturnType<NestExpressApplication['getHttpServer']>;
  cerrar: () => Promise<void>;
}

/**
 * Levanta `AppModule` con la configuración de prueba y la misma configuración HTTP que
 * `main.ts` (prefijo, pipes, cookies, verificación de rutas).
 */
export async function crearApp(
  opciones: {
    /**
     * Controladores que solo existen en la prueba (por ejemplo, una ruta protegida para probar
     * los guards globales antes de que exista la ruta real). Deben declarar @Public o @Roles.
     */
    controladores?: Type[];
  } = {},
): Promise<AppDePrueba> {
  prepararEntornoPruebas();
  const modulo = await Test.createTestingModule({
    imports: [AppModule],
    controllers: opciones.controladores ?? [],
  }).compile();
  const app = modulo.createNestApplication<NestExpressApplication>({ bufferLogs: true });
  configurarApp(app);
  await app.init();

  return {
    app,
    prisma: app.get(PrismaService),
    redis: app.get(RedisService),
    servidor: app.getHttpServer(),
    cerrar: () => app.close(),
  };
}
