import { execSync } from 'node:child_process';
import { resolve } from 'node:path';

const DATABASE_URL_TEST_POR_DEFECTO =
  'postgresql://orientacion:orientacion@localhost:5433/orientacion_test?schema=public&connection_limit=5';
const REDIS_URL_TEST_POR_DEFECTO = 'redis://localhost:6380';

/** Variables de la aplicación en las pruebas; se fijan antes de que se lea el `.env` de la raíz. */
export const ENTORNO_PRUEBAS: Record<string, string> = {
  NODE_ENV: 'test',
  JWT_SECRET: 'secreto-de-pruebas-de-integracion-0123456789',
  COOKIE_SECURE: 'false',
  BCRYPT_COST: '4',
  CORS_ORIGINS: 'http://localhost:5173',
  // Las pruebas simulan clientes de distintas IP con X-Forwarded-For (un proxy delante).
  TRUST_PROXY_HOPS: '1',
  UNIVERSIDAD_POR_DEFECTO: 'unsch',
  SENTRY_DSN: '',
  METRICS_TOKEN: '',
  ADMIN_INICIAL_EMAIL: 'admin.pruebas@orientacion.local',
  ADMIN_INICIAL_PASSWORD: 'AdminPruebas2026',
};

/** Apunta el proceso a docker-compose.test.yml. Lo usan el globalSetup y `crear-app.ts`. */
export function prepararEntornoPruebas(): void {
  const databaseUrl = process.env.TEST_DATABASE_URL ?? DATABASE_URL_TEST_POR_DEFECTO;
  if (!new URL(databaseUrl).pathname.endsWith('_test')) {
    throw new Error(
      'Las pruebas de integración solo se ejecutan sobre una BD cuyo nombre termina en _test.',
    );
  }
  process.env.DATABASE_URL = databaseUrl;
  process.env.REDIS_URL = process.env.TEST_REDIS_URL ?? REDIS_URL_TEST_POR_DEFECTO;
  for (const [clave, valor] of Object.entries(ENTORNO_PRUEBAS)) process.env[clave] = valor;
}

/**
 * globalSetup de Jest: aplica las migraciones sobre `orientacion_test` y siembra UNSCH, sus
 * carreras y los documentos legales v1 (el seed es idempotente).
 */
export default function setupIntegracion(): void {
  prepararEntornoPruebas();
  const opciones = { cwd: resolve(__dirname, '..'), env: process.env, stdio: 'inherit' as const };
  execSync('npx prisma migrate deploy', opciones);
  execSync('npx tsx prisma/seed.ts', opciones);
}
