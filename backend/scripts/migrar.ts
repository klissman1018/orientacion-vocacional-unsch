/**
 * Comando previo al despliegue de `api` en Railway (F02, R-07):
 *   node dist/scripts/migrar.js
 * Ejecuta `prisma migrate deploy` y, si la base todavía no acepta conexiones (P1001, típico de
 * PostgreSQL *Serverless* dormido en staging), lo reintenta durante un máximo de 3 minutos.
 * Cualquier otro error falla en el acto. Variables: las de Prisma (DATABASE_URL).
 */
import { spawn } from 'node:child_process';
import {
  type ResultadoMigracion,
  migrarConReintento,
} from '../src/shared/prisma/reintento-migraciones';

/** Una ejecución del CLI de Prisma: muestra su salida tal cual y la guarda para revisarla. */
function ejecutarPrisma(): Promise<ResultadoMigracion> {
  const cli = require.resolve('prisma/build/index.js');
  return new Promise((resolver) => {
    const hijo = spawn(process.execPath, [cli, 'migrate', 'deploy'], {
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let salida = '';
    hijo.stdout.on('data', (trozo: Buffer) => {
      process.stdout.write(trozo);
      salida += trozo.toString();
    });
    hijo.stderr.on('data', (trozo: Buffer) => {
      process.stderr.write(trozo);
      salida += trozo.toString();
    });
    hijo.on('error', (error) => resolver({ codigo: 1, salida: String(error) }));
    hijo.on('close', (codigo) => resolver({ codigo: codigo ?? 1, salida }));
  });
}

migrarConReintento({
  ejecutar: ejecutarPrisma,
  esperar: (ms) => new Promise((r) => setTimeout(r, ms)),
  ahora: () => Date.now(),
  log: (mensaje) => console.log(`[migrar] ${mensaje}`),
}).then(
  (codigo) => process.exit(codigo),
  (error: unknown) => {
    console.error('[migrar]', error);
    process.exit(1);
  },
);
