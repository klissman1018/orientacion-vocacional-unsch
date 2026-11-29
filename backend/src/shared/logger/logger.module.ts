import type { IncomingMessage, ServerResponse } from 'node:http';
import { Module, RequestMethod } from '@nestjs/common';
import { LoggerModule as PinoLoggerModule } from 'nestjs-pino';
import { v7 as uuidv7 } from 'uuid';
import { Configuracion } from '../config/configuracion';
import { opcionesPinoBase } from './redaccion';

/** Un `X-Request-Id` recibido se reutiliza solo si es corto y seguro para los logs. */
const REQUEST_ID_VALIDO = /^[A-Za-z0-9._:-]{8,128}$/;

const RUTAS_SIN_LOG_DE_ACCESO = new Set(['/health', '/metrics']);

export function generarRequestId(req: IncomingMessage, res: ServerResponse): string {
  const recibido = req.headers['x-request-id'];
  const id = typeof recibido === 'string' && REQUEST_ID_VALIDO.test(recibido) ? recibido : uuidv7();
  res.setHeader('X-Request-Id', id);
  return id;
}

export function nivelDeLog(config: Configuracion): string {
  if (config.NODE_ENV === 'test') return 'warn';
  return config.esProduccion ? 'info' : 'debug';
}

/** Logs JSON con `requestId` (principio X), sin contraseñas, correos ni cookies (Ley N.° 29733). */
@Module({
  imports: [
    PinoLoggerModule.forRootAsync({
      inject: [Configuracion],
      useFactory: (config: Configuracion) => ({
        forRoutes: [{ path: '{*splat}', method: RequestMethod.ALL }],
        pinoHttp: {
          ...opcionesPinoBase(nivelDeLog(config)),
          genReqId: generarRequestId,
          // `requestId` en la raíz de cada línea, para unir la respuesta con los logs.
          customProps: (req: IncomingMessage & { id?: unknown }) => ({ requestId: req.id }),
          autoLogging: {
            ignore: (req: IncomingMessage) =>
              RUTAS_SIN_LOG_DE_ACCESO.has(req.url?.split('?')[0] ?? ''),
          },
          serializers: {
            // Sin la query: la búsqueda del administrador (`q`) puede contener nombres o correos.
            req: (req: { method: string; url: string; headers: object }) => ({
              method: req.method,
              url: req.url?.split('?')[0],
              headers: req.headers,
            }),
            res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
          },
          customLogLevel: (_req: IncomingMessage, res: ServerResponse, error?: Error) => {
            if (error || res.statusCode >= 500) return 'error';
            if (res.statusCode >= 400) return 'warn';
            return 'info';
          },
        },
      }),
    }),
  ],
})
export class LoggerModule {}
