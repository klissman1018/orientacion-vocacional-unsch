/**
 * Solo para desarrollo: borra las cuentas de prueba (`*@prueba.local`) que crearon las pruebas
 * E2E antiguas en la base local, con su perfil, consentimientos, refresh tokens y auditoría.
 *   npx tsx scripts/limpiar-usuarios-prueba.ts             → solo muestra cuántas hay
 *   npx tsx scripts/limpiar-usuarios-prueba.ts --confirmar → las borra
 * Se niega a correr con NODE_ENV=production. Nunca toca cuentas de otros dominios.
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { PrismaClient } from '@prisma/client';

const DOMINIO_PRUEBA = '@prueba.local';

const AYUDA = `Borra las cuentas de prueba (*@prueba.local) con sus datos relacionados.
  node dist/scripts/limpiar-usuarios-prueba.js              solo muestra cuántas hay
  node dist/scripts/limpiar-usuarios-prueba.js --confirmar  las borra
Se niega a correr con NODE_ENV=production. Variable: DATABASE_URL.`;

async function main(): Promise<void> {
  if (process.argv.includes('--ayuda')) {
    console.log(AYUDA);
    return;
  }
  const envRaiz = path.resolve(__dirname, '..', '..', '.env');
  if (existsSync(envRaiz)) process.loadEnvFile(envRaiz);
  if (process.env.NODE_ENV === 'production') throw new Error('No se usa en producción.');
  const { values } = parseArgs({ options: { confirmar: { type: 'boolean', default: false } } });

  const prisma = new PrismaClient();
  try {
    const usuarios = await prisma.usuario.findMany({
      where: { email: { endsWith: DOMINIO_PRUEBA } },
      select: { id: true },
    });
    const ids = usuarios.map((u) => u.id);
    console.log(`Cuentas ${DOMINIO_PRUEBA} encontradas: ${ids.length}.`);
    if (!values.confirmar || ids.length === 0) {
      if (ids.length > 0) console.log('Nada se borró. Repite con --confirmar para borrarlas.');
      return;
    }

    const borrados = await prisma.$transaction(async (tx) => {
      // La auditoría es de solo inserción en la aplicación; aquí se borran solo filas de prueba.
      const auditoria = await tx.auditoria.deleteMany({
        where: { OR: [{ usuarioId: { in: ids } }, { entidadId: { in: ids } }] },
      });
      const consentimientos = await tx.consentimiento.deleteMany({
        where: { usuarioId: { in: ids } },
      });
      // perfiles y refresh_tokens se borran en cascada.
      const cuentas = await tx.usuario.deleteMany({ where: { id: { in: ids } } });
      return {
        cuentas: cuentas.count,
        consentimientos: consentimientos.count,
        auditoria: auditoria.count,
      };
    });
    console.log(
      `Borradas ${borrados.cuentas} cuentas, ${borrados.consentimientos} consentimientos y ${borrados.auditoria} filas de auditoría.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
