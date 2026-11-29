import { RequestMethod } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import { verificarRutas } from './shared/auth/verificar-rutas';
import { Configuracion } from './shared/config/configuracion';
import { completarErrores, ProblemaDto } from './shared/errores/openapi-errores';
import { crearValidationPipe } from './shared/errores/validation.pipe';
import { crearMiddlewareIpCliente } from './shared/seguridad/ip-cliente';
import { crearMiddlewareOrigenBorde } from './shared/seguridad/origen-borde.middleware';

export const PREFIJO_API = 'api/v1';

/** Rutas de operación que quedan fuera de `/api/v1` (contracts/api-v1.md, *Operación*). */
const RUTAS_SIN_PREFIJO = [
  { path: 'health', method: RequestMethod.GET },
  { path: 'metrics', method: RequestMethod.GET },
];

export function swaggerHabilitado(config: Configuracion): boolean {
  return !config.esProduccion || config.SWAGGER_HABILITADO;
}

/**
 * Configuración HTTP común a `main.ts` y a las pruebas de integración, para que prueben
 * exactamente la misma aplicación.
 */
export function configurarApp(app: NestExpressApplication): void {
  const config = app.get(Configuracion);

  app.useLogger(app.get(Logger));
  app.set('trust proxy', config.TRUST_PROXY_HOPS > 0 ? config.TRUST_PROXY_HOPS : false);
  app.disable('x-powered-by');

  // Antes que todo lo demás (y que los limitadores, que son guards): solo se atiende lo que pasó
  // por Cloudflare, y la IP del cliente sale de CF-Connecting-IP (F02, research R-11).
  app.use(crearMiddlewareOrigenBorde(config));
  app.use(crearMiddlewareIpCliente(config));

  app.use(helmet());
  app.enableCors({
    origin: config.CORS_ORIGINS,
    credentials: true,
    exposedHeaders: ['X-Request-Id', 'Retry-After'],
  });
  app.use(cookieParser());

  app.setGlobalPrefix(PREFIJO_API, { exclude: RUTAS_SIN_PREFIJO });
  app.useGlobalPipes(crearValidationPipe());

  if (swaggerHabilitado(config)) {
    const documento = SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .setTitle('Ruta Wari · API de orientación vocacional')
        .setDescription('Contrato: specs/001-auth-roles-consent/contracts/api-v1.md')
        .setVersion('1')
        .addBearerAuth()
        .addCookieAuth('rt')
        .build(),
      { extraModels: [ProblemaDto] },
    );
    completarErrores(documento);
    SwaggerModule.setup('api/docs', app, documento, { jsonDocumentUrl: 'api/docs/openapi.json' });
  }

  // Denegación por defecto: ninguna ruta sin @Public ni @Roles (research R-07).
  verificarRutas(app);
  app.enableShutdownHooks();
}
