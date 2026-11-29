/**
 * Solo para desarrollo y pruebas (quickstart §3, fila 14): ejecuta ahora la anonimización que el
 * worker hace cada día a las 03:00.
 *   npm run worker:anonimizar-ahora -w backend            → anonimiza las cuentas ya vencidas
 *   npm run worker:anonimizar-ahora -w backend -- --vencer → antes, vence el plazo de TODAS las
 *                                                           cuentas pendientes de eliminación
 * Se niega a correr con NODE_ENV=production.
 *
 * No usa la inyección de dependencias de Nest: `tsx` no emite los metadatos de los decoradores.
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { AnonimizarCuentaService } from '../src/modules/auth/application/anonimizar-cuenta.service';
import { AuditoriaService } from '../src/modules/auth/application/auditoria.service';
import { AuditoriaRepository } from '../src/modules/auth/infrastructure/auditoria.repository';
import { RefreshTokensRepository } from '../src/modules/auth/infrastructure/refresh-tokens.repository';
import { PrismaService } from '../src/shared/prisma/prisma.service';

const AYUDA = `Ejecuta ahora la anonimización diaria del worker (solo desarrollo y pruebas).
  node dist/scripts/anonimizar-ahora.js            anonimiza las cuentas ya vencidas
  node dist/scripts/anonimizar-ahora.js --vencer   antes, vence el plazo de TODAS las pendientes
Se niega a correr con NODE_ENV=production. Variable: DATABASE_URL.`;

async function main(): Promise<void> {
  if (process.argv.includes('--ayuda')) {
    console.log(AYUDA);
    return;
  }
  const envRaiz = path.resolve(__dirname, '..', '..', '.env');
  if (existsSync(envRaiz)) process.loadEnvFile(envRaiz);
  if (process.env.NODE_ENV === 'production') {
    throw new Error('anonimizar-ahora es solo para desarrollo y pruebas; no se usa en producción.');
  }
  const { values } = parseArgs({ options: { vencer: { type: 'boolean', default: false } } });

  const prisma = new PrismaService();
  try {
    if (values.vencer) {
      const { count } = await prisma.usuario.updateMany({
        where: { estado: 'pendiente_eliminacion' },
        data: { anonimizarDesde: new Date() },
      });
      console.log(`Plazo vencido en ${count} cuentas pendientes de eliminación.`);
    }
    const servicio = new AnonimizarCuentaService(
      prisma,
      new AuditoriaService(new AuditoriaRepository(prisma)),
      new RefreshTokensRepository(prisma),
    );
    const cuentas = await servicio.anonimizarVencidas();
    const tokens = await servicio.limpiarTokensVencidos();
    console.log(`Cuentas anonimizadas: ${cuentas}. Refresh tokens vencidos borrados: ${tokens}.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
