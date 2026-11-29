/**
 * Solo para las pruebas E2E: crea un administrador (o, con `--orientador`, un orientador) de la
 * UNSCH en la base que indique DATABASE_URL (las E2E le pasan la suya, `orientacion_e2e`), para
 * no usar (ni cambiarle la contraseña a) el administrador inicial de la persona.
 *   npx tsx scripts/crear-admin-e2e.ts <correo@prueba.local> <contraseña> [--sin-cambio] [--orientador]
 * Por defecto queda con `debe_cambiar_password = true`, como una cuenta creada por un
 * administrador. Se niega a correr con NODE_ENV=production o con un correo que no sea de prueba.
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';

async function main(): Promise<void> {
  const envRaiz = path.resolve(__dirname, '..', '..', '.env');
  if (existsSync(envRaiz)) process.loadEnvFile(envRaiz);

  const [email, password, ...opciones] = process.argv.slice(2);
  if (process.env.NODE_ENV === 'production') throw new Error('No se usa en producción.');
  if (!email?.endsWith('@prueba.local') || !password) {
    throw new Error(
      'Uso: crear-admin-e2e.ts <correo@prueba.local> <contraseña> [--sin-cambio] [--orientador]',
    );
  }

  const prisma = new PrismaClient();
  try {
    const unsch = await prisma.universidad.findUniqueOrThrow({ where: { slug: 'unsch' } });
    await prisma.usuario.create({
      data: {
        universidadId: unsch.id,
        email,
        passwordHash: await bcrypt.hash(password, 4),
        rol: opciones.includes('--orientador') ? 'orientador' : 'administrador',
        debeCambiarPassword: !opciones.includes('--sin-cambio'),
        perfil: { create: { nombres: 'Admin', apellidos: 'De Prueba' } },
      },
    });
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
