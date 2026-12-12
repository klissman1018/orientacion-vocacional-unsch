import { isIP } from 'node:net';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { Configuracion } from '../config/configuracion';
import { esDesdeBorde } from './origen-borde.middleware';

type ConfigIp = Pick<Configuracion, 'NODE_ENV'> &
  Partial<Pick<Configuracion, 'IP_CLIENTE_CABECERA'>>;

/**
 * Cabecera con la IP simulada de cada usuario virtual de k6, solo con `NODE_ENV=loadtest` (que la
 * configuración rechaza en producción). Ningún proxy la toca, a diferencia de X-Forwarded-For:
 * en el ensayo de T102 en staging (2026-12-12) el límite de login no contaba por la primera IP de
 * X-Forwarded-For, que algún proxy de la cadena Cloudflare → Railway cambia.
 */
export const CABECERA_IP_SIMULADA = 'x-ip-simulada';

function primerValor(cabecera: string | string[] | undefined): string | undefined {
  const valor = Array.isArray(cabecera) ? cabecera[0] : cabecera;
  return valor?.split(',')[0]?.trim() || undefined;
}

/**
 * IP real del cliente (FR-020, research R-11), en este orden:
 * 1. `NODE_ENV=loadtest`: la de `x-ip-simulada` (la que envía k6) o, si no viene, la primera de
 *    `X-Forwarded-For` (pruebas locales sin proxy o con el nginx del perfil `replicas`).
 * 2. Petición venida del borde (cabecera de origen válida) e `IP_CLIENTE_CABECERA` definida:
 *    el valor de esa cabecera (`CF-Connecting-IP`). Sin el origen válido nunca se usa, porque
 *    cualquiera podría enviarla.
 * 3. Si no, la de Express (`trust proxy` con `TRUST_PROXY_HOPS`, como en F01).
 * Un valor que no es una IP se ignora.
 */
export function resolverIpCliente(req: Request, config: ConfigIp): string | undefined {
  if (config.NODE_ENV === 'loadtest') {
    for (const cabecera of [CABECERA_IP_SIMULADA, 'x-forwarded-for']) {
      const ip = primerValor(req.headers[cabecera]);
      if (ip && isIP(ip)) return ip;
    }
  }
  if (config.IP_CLIENTE_CABECERA && esDesdeBorde(req)) {
    const ip = primerValor(req.headers[config.IP_CLIENTE_CABECERA]);
    if (ip && isIP(ip)) return ip;
  }
  return req.ip;
}

/**
 * Fija `req.ip` con la IP resuelta. Es la que leen el throttler (`getTracker`), el contexto de
 * la petición (bloqueo por intentos y auditoría) y los logs. `req.ips` queda vacía para que nadie
 * vuelva a leer la cadena de proxies.
 */
export function aplicarIpCliente(req: Request, config: ConfigIp): void {
  const ip = resolverIpCliente(req, config);
  if (ip === req.ip) return;
  Object.defineProperty(req, 'ip', { value: ip, configurable: true, enumerable: true });
  Object.defineProperty(req, 'ips', { value: [], configurable: true, enumerable: true });
}

export function crearMiddlewareIpCliente(config: ConfigIp): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction) => {
    aplicarIpCliente(req, config);
    next();
  };
}
