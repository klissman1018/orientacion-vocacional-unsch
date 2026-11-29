import type { RedisOptions } from 'ioredis';

/** Convierte `REDIS_URL` en opciones de ioredis (BullMQ no acepta la URL directamente). */
export function opcionesDesdeUrl(url: string): RedisOptions {
  const u = new URL(url);
  const db = u.pathname.length > 1 ? Number(u.pathname.slice(1)) : 0;
  return {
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
