/**
 * Datos semilla de F01 (research R-19). Idempotente: se puede ejecutar las veces que haga falta.
 *   npm run db:seed -w backend
 *
 * - Universidad UNSCH (slug `unsch`) y sus carreras (lista provisional, ver seed-data/).
 * - Perfil RIASEC aproximado de cada carrera (`carrera_dimensiones`, F05b): los pesos se
 *   reescriben en cada ejecución, para poder corregir el mapeo y volver a sembrar.
 * - Términos y política de privacidad v1 (borradores, ver legal/).
 * - Administrador inicial desde ADMIN_INICIAL_EMAIL y ADMIN_INICIAL_PASSWORD, con
 *   `debe_cambiar_password = true` y un perfil vacío.
 *
 * Al volver a ejecutarlo no cambia lo que ya existe: no reescribe un documento legal publicado
 * ni restablece la contraseña del administrador.
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { type DimensionRiasec, PrismaClient, type TipoDocumentoLegal } from '@prisma/client';
import bcrypt from 'bcrypt';
import { esCorreoValido, normalizarCorreo } from '../src/modules/auth/domain/correo';
import { validarContrasena } from '../src/modules/auth/domain/politica-contrasena';
import { tituloDeMarkdown } from '../src/modules/auth/application/documentos-legales.cache';
import { CARRERAS_RIASEC } from './seed-data/carreras-riasec';
import { CARRERAS_UNSCH, CARRERAS_VERIFICADAS } from './seed-data/carreras-unsch';

export const UNIVERSIDAD_UNSCH = {
  slug: 'unsch',
  siglas: 'UNSCH',
  nombre: 'Universidad Nacional de San Cristóbal de Huamanga',
};

const DOCUMENTOS_V1: readonly { tipo: TipoDocumentoLegal; archivo: string }[] = [
  { tipo: 'terminos', archivo: 'terminos-v1.md' },
  { tipo: 'privacidad', archivo: 'privacidad-v1.md' },
];

export class ErrorSeed extends Error {}

interface EntornoSeed {
  ADMIN_INICIAL_EMAIL?: string;
  ADMIN_INICIAL_PASSWORD?: string;
  BCRYPT_COST?: string;
}

export interface ResumenSeed {
  universidadId: string;
  carreras: number;
  perfilesRiasec: number;
  documentosCreados: number;
  administrador: 'creado' | 'existente';
}

function leerAdministrador(entorno: EntornoSeed): {
  email: string;
  password: string;
  costo: number;
} {
  const email = normalizarCorreo(entorno.ADMIN_INICIAL_EMAIL ?? '');
  const password = entorno.ADMIN_INICIAL_PASSWORD ?? '';
  if (!email || !password) {
    throw new ErrorSeed('Faltan ADMIN_INICIAL_EMAIL o ADMIN_INICIAL_PASSWORD.');
  }
  if (!esCorreoValido(email)) {
    throw new ErrorSeed('ADMIN_INICIAL_EMAIL no es un correo válido.');
  }
  const incumplidas = validarContrasena(password);
  if (incumplidas.length > 0) {
    throw new ErrorSeed(
      `ADMIN_INICIAL_PASSWORD no cumple la política de contraseñas (${incumplidas.join(', ')}).`,
    );
  }
  const costo = Number(entorno.BCRYPT_COST ?? 12);
  if (!Number.isInteger(costo) || costo < 4 || costo > 15) {
    throw new ErrorSeed('BCRYPT_COST debe ser un entero entre 4 y 15.');
  }
  return { email, password, costo };
}

export async function sembrar(
  prisma: PrismaClient,
  entorno: EntornoSeed,
  log: (mensaje: string) => void = console.log,
): Promise<ResumenSeed> {
  // Se valida antes de escribir nada, para no dejar la semilla a medias.
  const admin = leerAdministrador(entorno);

  if (!CARRERAS_VERIFICADAS) {
    console.warn(
      '⚠ La lista de carreras de la UNSCH es PROVISIONAL y no se ha verificado con el prospecto ' +
        'de admisión vigente (ver prisma/seed-data/carreras-unsch.ts y la tarea T167).',
    );
  }

  const universidad = await prisma.universidad.upsert({
    where: { slug: UNIVERSIDAD_UNSCH.slug },
    create: UNIVERSIDAD_UNSCH,
    update: {},
  });

  for (const carrera of CARRERAS_UNSCH) {
    await prisma.carrera.upsert({
      where: { universidadId_slug: { universidadId: universidad.id, slug: carrera.slug } },
      create: { ...carrera, universidadId: universidad.id },
      update: { nombre: carrera.nombre, areaAcademica: carrera.areaAcademica },
    });
  }

  // Las carreras que salieron de la lista se desactivan en lugar de borrarse: un perfil de
  // estudiante puede apuntar a ellas y no debe perder el dato sin aviso.
  const retiradas = await prisma.carrera.updateMany({
    where: {
      universidadId: universidad.id,
      activa: true,
      slug: { notIn: CARRERAS_UNSCH.map((c) => c.slug) },
    },
    data: { activa: false },
  });
  if (retiradas.count > 0) {
    log(`Carreras que ya no están en la lista, desactivadas: ${retiradas.count}.`);
  }

  const perfilesRiasec = await sembrarPerfilesRiasec(prisma, universidad.id);

  let documentosCreados = 0;
  for (const { tipo, archivo } of DOCUMENTOS_V1) {
    const contenido = readFileSync(path.join(DIR_LEGAL, archivo), 'utf8');
    const clave = { universidadId: universidad.id, tipo, version: 1 };
    const existente = await prisma.documentoLegal.findUnique({
      where: { universidadId_tipo_version: clave },
    });
    if (!existente) {
      await prisma.documentoLegal.create({
        data: {
          ...clave,
          titulo: tituloDeMarkdown(contenido, tipo),
          contenido,
          publicadoAt: new Date(),
        },
      });
      documentosCreados++;
    } else if (existente.contenido !== contenido) {
      // Un documento publicado no se modifica: los cambios van en una versión nueva.
      console.warn(
        `⚠ ${archivo} cambió, pero la versión 1 ya está publicada y no se modifica. ` +
          'Publica una versión nueva con `npm run legal:publicar -w backend`.',
      );
    }
  }

  const existenteAdmin = await prisma.usuario.findUnique({ where: { email: admin.email } });
  if (existenteAdmin && existenteAdmin.rol !== 'administrador') {
    throw new ErrorSeed(
      'ADMIN_INICIAL_EMAIL ya pertenece a una cuenta que no es de administrador.',
    );
  }
  if (!existenteAdmin) {
    await prisma.usuario.create({
      data: {
        universidadId: universidad.id,
        email: admin.email,
        passwordHash: await bcrypt.hash(admin.password, admin.costo),
        rol: 'administrador',
        debeCambiarPassword: true,
        perfil: { create: {} },
      },
    });
  }

  const resumen: ResumenSeed = {
    universidadId: universidad.id,
    carreras: CARRERAS_UNSCH.length,
    perfilesRiasec,
    documentosCreados,
    administrador: existenteAdmin ? 'existente' : 'creado',
  };
  log(
    `Seed listo: ${universidad.siglas}, ${resumen.carreras} carreras (${perfilesRiasec} con perfil RIASEC), ` +
      `${documentosCreados} documento(s) legal(es) nuevo(s), administrador ${resumen.administrador}.`,
  );
  return resumen;
}

/**
 * `--solo-riasec` (F05b): carga solo los pesos RIASEC de las carreras ya existentes. No crea
 * la universidad, no toca carreras, documentos, usuarios ni consentimientos, y no necesita las
 * variables del administrador. Seguro de ejecutar en producción todas las veces que haga falta.
 */
export async function sembrarSoloRiasec(
  prisma: PrismaClient,
  log: (mensaje: string) => void = console.log,
): Promise<number> {
  const universidad = await prisma.universidad.findUnique({
    where: { slug: UNIVERSIDAD_UNSCH.slug },
    select: { id: true },
  });
  if (!universidad) {
    throw new ErrorSeed('No existe la universidad UNSCH: ejecuta primero la semilla completa.');
  }
  const total = await sembrarPerfilesRiasec(prisma, universidad.id);
  log(`Perfiles RIASEC cargados: ${total} carreras (${total * 6} pesos).`);
  return total;
}

/**
 * Pesos RIASEC de cada carrera (F05b). Upsert de las 6 filas de cada carrera en una transacción:
 * el mapeo es una aproximación revisable, así que sí se sobrescribe. Falla si un slug del mapeo
 * no existe, para no dejar una carrera sin perfil por un error de tipeo.
 */
async function sembrarPerfilesRiasec(prisma: PrismaClient, universidadId: string): Promise<number> {
  const carreras = await prisma.carrera.findMany({
    where: { universidadId, slug: { in: CARRERAS_RIASEC.map((c) => c.slug) } },
    select: { id: true, slug: true },
  });
  const idPorSlug = new Map(carreras.map((c) => [c.slug, c.id]));
  const faltantes = CARRERAS_RIASEC.filter((c) => !idPorSlug.has(c.slug)).map((c) => c.slug);
  if (faltantes.length > 0) {
    throw new ErrorSeed(`El mapeo RIASEC nombra carreras que no existen: ${faltantes.join(', ')}.`);
  }
  await prisma.$transaction(
    CARRERAS_RIASEC.flatMap(({ slug, pesos }) =>
      Object.entries(pesos).map(([dimension, peso]) => {
        const clave = { carreraId: idPorSlug.get(slug)!, dimension: dimension as DimensionRiasec };
        return prisma.carreraDimension.upsert({
          where: { carreraId_dimension: clave },
          create: { ...clave, peso },
          update: { peso },
        });
      }),
    ),
  );
  return CARRERAS_RIASEC.length;
}

/**
 * Carpeta de los documentos legales: junto a este archivo con `tsx` (`prisma/legal`), o
 * `backend/prisma/legal` cuando corre compilado en la imagen (`dist/scripts/seed.js`).
 */
const DIR_LEGAL =
  [path.join(__dirname, 'legal'), path.resolve(__dirname, '..', '..', 'prisma', 'legal')].find(
    (dir) => existsSync(dir),
  ) ?? path.join(__dirname, 'legal');

const AYUDA = `Siembra la universidad, sus carreras, los documentos legales v1 y el administrador inicial.
Es idempotente: no cambia lo que ya existe.
  --solo-riasec  Solo los pesos RIASEC de las carreras (carrera_dimensiones). No toca nada más
                 y no necesita las variables del administrador.
  Desarrollo: npm run db:seed -w backend
  En la imagen: node dist/scripts/seed.js
Variables: DATABASE_URL, ADMIN_INICIAL_EMAIL y ADMIN_INICIAL_PASSWORD.`;

async function main(): Promise<void> {
  if (process.argv.includes('--ayuda')) {
    console.log(AYUDA);
    return;
  }
  const envRaiz = path.resolve(__dirname, '..', '..', '.env');
  if (existsSync(envRaiz)) process.loadEnvFile(envRaiz);

  const prisma = new PrismaClient();
  try {
    if (process.argv.includes('--solo-riasec')) await sembrarSoloRiasec(prisma);
    else await sembrar(prisma, process.env);
  } catch (error) {
    console.error(`✖ ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  void main();
}
