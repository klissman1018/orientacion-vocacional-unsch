import { execSync } from 'node:child_process';
import { resolve } from 'node:path';

const DATABASE_URL_TEST_POR_DEFECTO =
  'postgresql://orientacion:orientacion@localhost:5433/orientacion_test?schema=public&connection_limit=5';
const REDIS_URL_TEST_POR_DEFECTO = 'redis://localhost:6380';

/**
 * globalSetup de Jest para la integración: apunta el proceso a los servicios de
 * docker-compose.test.yml y aplica las migraciones sobre `orientacion_test`.
 */
export default function setupIntegracion(): void {
  const databaseUrl = process.env.TEST_DATABASE_URL ?? DATABASE_URL_TEST_POR_DEFECTO;

  if (!new URL(databaseUrl).pathname.endsWith('_test')) {
    throw new Error(
      'Las pruebas de integración solo se ejecutan sobre una BD cuyo nombre termina en _test.',
    );
  }

  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL = databaseUrl;
  process.env.REDIS_URL = process.env.TEST_REDIS_URL ?? REDIS_URL_TEST_POR_DEFECTO;

  execSync('npx prisma migrate deploy', {
    cwd: resolve(__dirname, '..'),
    env: process.env,
    stdio: 'inherit',
  });
}
