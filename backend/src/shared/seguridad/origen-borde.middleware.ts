import { createHash, timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { Configuracion } from '../config/configuracion';
import { CodigoError, DEFINICION_ERRORES } from '../errores/codigos';

/** Cabecera que añade la *transform rule* de Cloudflare en `api` y `api-staging` (R-10, R-11). */
export const CABECERA_ORIGEN_BORDE = 'x-origen-borde';

const DESDE_BORDE = Symbol('desdeBorde');

type PeticionMarcada = Request & { [DESDE_BORDE]?: true };

/** Marca la petición como llegada a través de Cloudflare (cabecera de origen válida). */
export function marcarDesdeBorde(req: Request): void {
  (req as PeticionMarcada)[DESDE_BORDE] = true;
}

/** `true` si la petición traía una cabecera de origen válida. */
export function esDesdeBorde(req: Request): boolean {
  return (req as PeticionMarcada)[DESDE_BORDE] === true;
}

const resumen = (valor: string): Buffer => createHash('sha256').update(valor).digest();

/**
 * Compara el valor recibido con cada secreto aceptado en tiempo constante: se comparan los
 * resúmenes SHA-256 (misma longitud) y se revisan todos los secretos, sin salir al primer acierto.
 */
export function origenValido(
  recibido: string | string[] | undefined,
  secretos: readonly string[],
): boolean {
  if (typeof recibido !== 'string' || recibido.length === 0) return false;
  const valor = resumen(recibido);
  let valido = false;
  for (const secreto of secretos) {
    if (timingSafeEqual(valor, resumen(secreto))) valido = true;
  }
  return valido;
}

function rechazar(req: Request, res: Response): void {
  const codigo = CodigoError.OrigenNoPermitido;
  const { status, titulo } = DEFINICION_ERRORES[codigo];
  res
    .status(status)
    .setHeader('Content-Type', 'application/problem+json')
    .setHeader('Cache-Control', 'no-store')
    .end(
      JSON.stringify({
        type: `/problemas/${codigo}`,
        title: titulo,
        status,
        detail: titulo,
        instance: (req.originalUrl ?? req.path).split('?')[0],
        code: codigo,
      }),
    );
}

/**
 * Protección del origen (FR-026): con `ORIGEN_BORDE_SECRETO` definido, la API solo atiende las
 * peticiones que pasaron por Cloudflare. `GET /health` queda libre para el healthcheck de Railway
 * y no revela nada. Sin secreto (local, CI) no hace nada.
 */
export function crearMiddlewareOrigenBorde(
  config: Pick<Configuracion, 'ORIGEN_BORDE_SECRETO'>,
): RequestHandler {
  const secretos = config.ORIGEN_BORDE_SECRETO ?? [];
  if (secretos.length === 0) {
    return (_req: Request, _res: Response, next: NextFunction) => next();
  }
  return (req: Request, res: Response, next: NextFunction) => {
    if (origenValido(req.headers[CABECERA_ORIGEN_BORDE], secretos)) {
      marcarDesdeBorde(req);
      next();
      return;
    }
    if ((req.method === 'GET' || req.method === 'HEAD') && req.path === '/health') {
      next();
      return;
    }
    rechazar(req, res);
  };
}
