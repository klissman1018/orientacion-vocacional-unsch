import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { sembrar } from '../prisma/seed';
import { type AppDePrueba, crearApp } from './utils/crear-app';
import { limpiar } from './utils/limpiar';
import { ENTORNO_PRUEBAS } from './setup-integracion';

const ENTORNO_SEED = {
  ADMIN_INICIAL_EMAIL: ENTORNO_PRUEBAS.ADMIN_INICIAL_EMAIL,
  ADMIN_INICIAL_PASSWORD: ENTORNO_PRUEBAS.ADMIN_INICIAL_PASSWORD,
  BCRYPT_COST: '4',
};

describe('Seed (integración)', () => {
  let prueba: AppDePrueba;

  beforeAll(async () => {
    prueba = await crearApp();
  });

  beforeEach(async () => {
    await limpiar(prueba.prisma, prueba.redis);
  });

  afterAll(async () => {
    await prueba.cerrar();
  });

  const administradores = () =>
    prueba.prisma.usuario.findMany({
      where: { rol: 'administrador', universidad: { slug: 'unsch' } },
    });

  it('deja exactamente un administrador de la UNSCH que debe cambiar su contraseña', async () => {
    const resumen = await sembrar(prueba.prisma, ENTORNO_SEED, () => undefined);
    expect(resumen.administrador).toBe('creado');

    const admins = await administradores();
    expect(admins).toHaveLength(1);
    expect(admins[0]).toMatchObject({
      email: ENTORNO_PRUEBAS.ADMIN_INICIAL_EMAIL,
      debeCambiarPassword: true,
      estado: 'activa',
    });
  });

  it('ejecutarlo dos veces no duplica nada ni restablece la contraseña', async () => {
    await sembrar(prueba.prisma, ENTORNO_SEED, () => undefined);
    const antes = {
      carreras: await prueba.prisma.carrera.count(),
      documentos: await prueba.prisma.documentoLegal.count(),
      universidades: await prueba.prisma.universidad.count(),
      admin: (await administradores())[0],
    };

    const segunda = await sembrar(prueba.prisma, ENTORNO_SEED, () => undefined);
    expect(segunda).toMatchObject({ administrador: 'existente', documentosCreados: 0 });
    expect(await prueba.prisma.carrera.count()).toBe(antes.carreras);
    expect(await prueba.prisma.documentoLegal.count()).toBe(antes.documentos);
    expect(await prueba.prisma.universidad.count()).toBe(antes.universidades);
    const admins = await administradores();
    expect(admins).toHaveLength(1);
    expect(admins[0].passwordHash).toBe(antes.admin.passwordHash);
  });

  it('sin ADMIN_INICIAL_PASSWORD el seed termina con código 1', () => {
    // Vacía (no ausente): así el `.env` de la raíz no la vuelve a llenar.
    const resultado = spawnSync('npx', ['tsx', 'prisma/seed.ts'], {
      cwd: resolve(__dirname, '..'),
      env: { ...process.env, ADMIN_INICIAL_PASSWORD: '' },
      encoding: 'utf8',
      shell: process.platform === 'win32',
    });
    expect(resultado.status).toBe(1);
    expect(resultado.stderr).toContain('ADMIN_INICIAL_PASSWORD');
  }, 60_000);
});
