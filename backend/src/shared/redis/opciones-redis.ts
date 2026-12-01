import type { RedisOptions } from 'ioredis';

const FAMILIAS = new Set([0, 4, 6]);

/**
 * Convierte `REDIS_URL` en opciones de ioredis (BullMQ no acepta la URL directamente). Las usan la
 * conexión de la API (y con ella el throttler) y la de BullMQ.
 *
 * `family` es 0 por defecto (o el `?family=` de la URL): así `redis.railway.internal` se resuelve
 * por IPv4 o IPv6, porque la red privada de Railway era solo IPv6 en entornos antiguos (R-04).
 */
export function opcionesDesdeUrl(url: string): RedisOptions {
  const u = new URL(url);
  const db = u.pathname.length > 1 ? Number(u.pathname.slice(1)) : 0;
  const familia = Number(u.searchParams.get('family') ?? 0);
  return {
    family: FAMILIAS.has(familia) ? familia : 0,
    host: u.hostname,
    port: u.port ? Number(u.port) : 6379,
    username: u.username ? decodeURIComponent(u.username) : undefined,
    password: u.password ? decodeURIComponent(u.password) : undefined,
    db: Number.isInteger(db) ? db : 0,
    tls: u.protocol === 'rediss:' ? {} : undefined,
  };
}

/** Reintentos de conexión con *backoff* exponencial, hasta 5 s entre intentos. */
export function estrategiaReconexion(intento: number): number {
  return Math.min(100 * 2 ** Math.min(intento, 6), 5000);
}
