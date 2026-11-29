import { spawnSync } from 'node:child_process';
import {
  comprobarBaseE2E,
  DIRECTORIO_BACKEND,
  E2E_DATABASE_URL,
  entornoBackendE2E,
} from './entorno';

/** Ejecuta un comando del backend con el entorno E2E; falla con su salida si no termina bien. */
function ejecutar(argumentos: string[], entrada?: string, permitirFallo = false): void {
  const resultado = spawnSync('npx', argumentos, {
    cwd: DIRECTORIO_BACKEND,
    env: entornoBackendE2E(),
    input: entrada,
    encoding: 'utf8',
    shell: process.platform === 'win32',
  });
  if (resultado.status !== 0 && !permitirFallo) {
    throw new Error(
      `Falló "npx ${argumentos.join(' ')}":\n${resultado.stdout}\n${resultado.stderr}`,
    );
  }
}

/** URL de la base de mantenimiento `postgres` del mismo servidor, para crear la base E2E. */
function urlMantenimiento(): string {
  const url = new URL(E2E_DATABASE_URL);
  url.pathname = '/postgres';
  url.search = '';
  return url.toString();
}

const SQL_VACIAR =
  'TRUNCATE TABLE "auditoria", "refresh_tokens", "consentimientos", "perfiles", "usuarios" RESTART IDENTITY CASCADE;';

/** Deja la base E2E sin usuarios (conserva universidades, carreras y documentos legales). */
export function vaciarUsuarios(): void {
  // `--schema` toma DATABASE_URL del entorno E2E (una URL con `&` no sobrevive al shell de Windows).
  ejecutar(['prisma', 'db', 'execute', '--stdin', '--schema', 'prisma/schema.prisma'], SQL_VACIAR);
}

/**
 * Antes de arrancar la API de las E2E (e2e/preparar-bd-cli.ts): crea la base E2E si no existe,
 * aplica las migraciones, siembra los datos base y vacía los usuarios de ejecuciones anteriores.
 */
export default function prepararBaseE2E(): void {
  comprobarBaseE2E();
  const nombre = new URL(E2E_DATABASE_URL).pathname.slice(1);
  // Si ya existe, CREATE DATABASE falla y se sigue: no hay "IF NOT EXISTS" en PostgreSQL.
  ejecutar(
    ['prisma', 'db', 'execute', '--stdin', '--url', urlMantenimiento()],
    `CREATE DATABASE "${nombre}";`,
    true,
  );
  ejecutar(['prisma', 'migrate', 'deploy']);
  ejecutar(['tsx', 'prisma/seed.ts']);
  vaciarUsuarios();
}
