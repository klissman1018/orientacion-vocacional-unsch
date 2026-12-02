import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ThrottlerException } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { reportarError } from '../observabilidad/sentry';
import { CodigoError, DEFINICION_ERRORES } from './codigos';
import { errorSeguro } from './error-seguro';
import { type ErrorDeCampo, ProblemaException } from './problema.exception';

/** Cuerpo `application/problem+json` (RFC 9457) con las extensiones del contrato. */
export interface Problema {
  type: string;
  title: string;
  status: number;
  detail: string;
  instance: string;
  requestId?: string;
  code: CodigoError;
  errors?: ErrorDeCampo[];
  [extension: string]: unknown;
}

interface ProblemaResuelto {
  codigo: CodigoError;
  status: number;
  detail: string;
  errors?: ErrorDeCampo[];
  retryAfter?: number;
  extra?: Record<string, unknown>;
}

const CODIGO_POR_ESTADO: Partial<Record<number, CodigoError>> = {
  [HttpStatus.BAD_REQUEST]: CodigoError.SolicitudInvalida,
  [HttpStatus.UNAUTHORIZED]: CodigoError.SesionInvalida,
  [HttpStatus.FORBIDDEN]: CodigoError.SinPermiso,
  [HttpStatus.NOT_FOUND]: CodigoError.NoEncontrado,
  [HttpStatus.CONFLICT]: CodigoError.Conflicto,
  [HttpStatus.UNPROCESSABLE_ENTITY]: CodigoError.Validacion,
  [HttpStatus.TOO_MANY_REQUESTS]: CodigoError.DemasiadasPeticiones,
  [HttpStatus.SERVICE_UNAVAILABLE]: CodigoError.ServicioNoDisponible,
};

/** Errores de ioredis cuando Redis no responde: las rutas fallan cerradas con 503. */
function esErrorDeRedis(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return (
    error.name === 'MaxRetriesPerRequestError' ||
    /Connection is closed|Command timed out|ECONNREFUSED.*6379|Stream isn't writeable/i.test(
      error.message,
    )
  );
}

/** Prisma no alcanza PostgreSQL o la conexión se cerró (base dormida, reinicio o caída). */
const CODIGOS_BASE_INALCANZABLE = new Set(['P1001', 'P1002', 'P1017']);
/** Al conectar por primera vez, Prisma suele omitir `errorCode`: queda el texto de P1001. */
const TEXTO_BASE_INALCANZABLE = "Can't reach database server";

function esBaseInalcanzable(error: unknown): boolean {
  if (error instanceof Prisma.PrismaClientInitializationError) {
    return (
      CODIGOS_BASE_INALCANZABLE.has(error.errorCode ?? '') ||
      error.message.includes(TEXTO_BASE_INALCANZABLE)
    );
  }
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    CODIGOS_BASE_INALCANZABLE.has(error.code)
  );
}

export function resolverProblema(error: unknown): ProblemaResuelto {
  if (error instanceof ProblemaException) {
    return {
      codigo: error.codigo,
      status: error.getStatus(),
      detail: error.message,
      errors: error.opciones.errors,
      retryAfter: error.opciones.retryAfter,
      extra: error.opciones.extra,
    };
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    const destino = JSON.stringify(error.meta?.target ?? '');
    const codigo = destino.includes('email') ? CodigoError.CorreoRegistrado : CodigoError.Conflicto;
    return { codigo, status: 409, detail: DEFINICION_ERRORES[codigo].titulo };
  }

  if (error instanceof ThrottlerException) {
    return {
      codigo: CodigoError.DemasiadasPeticiones,
      status: 429,
      detail: 'Vas muy rápido. Espera un momento.',
    };
  }

  if (error instanceof HttpException) {
    const status = error.getStatus();
    const codigo =
      CODIGO_POR_ESTADO[status] ??
      (status >= 500 ? CodigoError.ErrorInterno : CodigoError.SolicitudInvalida);
    // Los mensajes por defecto de Nest ("Cannot GET /x") no se exponen tal cual.
    const detail =
      status === 404 ? 'No encontramos lo que buscas.' : DEFINICION_ERRORES[codigo].titulo;
    return { codigo, status, detail };
  }

  if (esErrorDeRedis(error) || esBaseInalcanzable(error)) {
    return {
      codigo: CodigoError.ServicioNoDisponible,
      status: 503,
      detail: 'Tenemos un problema momentáneo. Inténtalo en unos minutos.',
      retryAfter: 5,
    };
  }

  return {
    codigo: CodigoError.ErrorInterno,
    status: 500,
    detail: 'Ocurrió un error inesperado.',
  };
}

/** Convierte cualquier excepción en Problem Details y reporta los 5xx a Sentry. */
@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(error: unknown, host: ArgumentsHost): void {
    if (host.getType() !== 'http') throw error;

    const ctx = host.switchToHttp();
    const req = ctx.getRequest<Request>();
    const res = ctx.getResponse<Response>();
    const resuelto = resolverProblema(error);
    const requestId = typeof req.id === 'string' ? req.id : undefined;

    if (resuelto.status >= 500) {
      // Sin los argumentos de la consulta que Prisma pone en sus mensajes (T165).
      const seguro = errorSeguro(error);
      this.logger.error(
        { err: seguro, requestId, code: resuelto.codigo },
        seguro instanceof Error ? seguro.stack : String(seguro),
      );
      // La base inalcanzable responde 503, pero se sigue avisando como fallo.
      if (resuelto.codigo === CodigoError.ErrorInterno || esBaseInalcanzable(error)) {
        reportarError(seguro, { requestId });
      }
    }

    if (res.headersSent) return;

    const cuerpo: Problema = {
      type: `/problemas/${resuelto.codigo}`,
      title: DEFINICION_ERRORES[resuelto.codigo].titulo,
      status: resuelto.status,
      detail: resuelto.detail,
      instance: req.originalUrl?.split('?')[0] ?? req.url,
      requestId,
      code: resuelto.codigo,
      ...(resuelto.errors ? { errors: resuelto.errors } : {}),
      ...(resuelto.extra ?? {}),
    };

    // @nestjs/throttler usa `Retry-After-{nombre}` en los límites con nombre (registro, login);
    // los clientes solo entienden `Retry-After`.
    if (error instanceof ThrottlerException && resuelto.retryAfter === undefined) {
      const conSufijo = res.getHeaderNames().find((h) => h.startsWith('retry-after'));
      const segundos = conSufijo ? Number(res.getHeader(conSufijo)) : Number.NaN;
      if (Number.isFinite(segundos) && segundos > 0) resuelto.retryAfter = Math.ceil(segundos);
    }
    if (resuelto.retryAfter !== undefined) {
      res.setHeader('Retry-After', String(resuelto.retryAfter));
    }
    res
      .status(resuelto.status)
      .setHeader('Cache-Control', 'no-store')
      .type('application/problem+json')
      .send(JSON.stringify(cuerpo));
  }
}
