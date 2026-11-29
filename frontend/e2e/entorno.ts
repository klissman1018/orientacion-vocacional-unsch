import { fileURLToPath } from 'node:url';

/**
 * Entorno propio de las pruebas E2E: **nunca** la base de desarrollo. Por defecto usan la base
 * `orientacion_e2e` del PostgreSQL de `docker-compose.test.yml` (:5433) y la base 1 de su Redis
 * (:6380), para no chocar con las pruebas de integración, que usan `orientacion_test` y la base 0.
 * La CI las fija con `E2E_DATABASE_URL` y `E2E_REDIS_URL`.
 */
export const E2E_DATABASE_URL =
  process.env.E2E_DATABASE_URL ??
  'postgresql://orientacion:orientacion@localhost:5433/orientacion_e2e?schema=public&connection_limit=10';
export const E2E_REDIS_URL = process.env.E2E_REDIS_URL ?? 'redis://localhost:6380/1';

/** Puertos distintos de los de desarrollo (3000 y 4173): nunca se reutiliza la API de `npm run dev`. */
export const PUERTO_API_E2E = Number(process.env.E2E_API_PORT ?? 3100);
export const PUERTO_PREVIEW_E2E = Number(process.env.E2E_PREVIEW_PORT ?? 4174);

export const DIRECTORIO_BACKEND = fileURLToPath(new URL('../../backend/', import.meta.url));

/** Solo se aceptan bases cuyo nombre termina en `_e2e`: protege la base de desarrollo. */
export function comprobarBaseE2E(url = E2E_DATABASE_URL): void {
  const nombre = new URL(url).pathname.replace(/^\//, '');
  if (!nombre.endsWith('_e2e')) {
    throw new Error(
      `Las pruebas E2E solo usan una base cuyo nombre termina en _e2e (recibida: ${nombre}).`,
    );
  }
}

/** Variables con las que corren la API y los scripts del backend durante las E2E. */
export function entornoBackendE2E(): NodeJS.ProcessEnv {
  comprobarBaseE2E();
  return {
    ...process.env,
    DATABASE_URL: E2E_DATABASE_URL,
    REDIS_URL: E2E_REDIS_URL,
    PORT: String(PUERTO_API_E2E),
    // El preview de las E2E corre en otro puerto: su Origin debe estar permitido en /auth/refresh.
    CORS_ORIGINS: `http://localhost:${PUERTO_PREVIEW_E2E}`,
  };
}
