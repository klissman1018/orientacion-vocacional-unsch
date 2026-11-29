/**
 * Publica la versión siguiente de un documento legal e invalida la caché de Redis (research R-13).
 * La próxima sesión de cada persona le pedirá aceptarla (FR-009).
 *
 *   npm run legal:publicar -w backend -- --tipo=terminos --archivo=prisma/legal/terminos-v2.md
 *   npm run legal:publicar -w backend -- --tipo=privacidad --archivo=... --universidad=unsch
 *
 * No usa la inyección de dependencias de Nest: `tsx` no emite los metadatos de los decoradores.
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { PrismaClient, type TipoDocumentoLegal } from '@prisma/client';
import Redis from 'ioredis';
import {
  claveVigentes,
  tituloDeMarkdown,
} from '../src/modules/auth/application/documentos-legales.cache';

const TIPOS: readonly TipoDocumentoLegal[] = ['terminos', 'privacidad'];

class ErrorUso extends Error {}

function leerArgumentos() {
  const { values } = parseArgs({
    options: {
      tipo: { type: 'string' },
      archivo: { type: 'string' },
      universidad: { type: 'string' },
    },
  });
  const tipo = values.tipo as TipoDocumentoLegal | undefined;
  if (!tipo || !TIPOS.includes(tipo))
    throw new ErrorUso('--tipo debe ser "terminos" o "privacidad".');
  if (!values.archivo) throw new ErrorUso('Falta --archivo con el Markdown del documento.');
  const archivo = path.resolve(process.cwd(), values.archivo);
  if (!existsSync(archivo)) throw new ErrorUso(`No existe el archivo ${archivo}.`);
  return {
    tipo,
    archivo,
    universidad: values.universidad ?? process.env.UNIVERSIDAD_POR_DEFECTO ?? 'unsch',
  };
}

const AYUDA = `Publica la versión siguiente de un documento legal e invalida la caché de Redis.
  node dist/scripts/publicar-documento-legal.js --tipo=terminos|privacidad --archivo=<ruta.md> [--universidad=unsch]
Variables: DATABASE_URL y REDIS_URL.`;

async function main(): Promise<void> {
  if (process.argv.includes('--ayuda')) {
    console.log(AYUDA);
    return;
  }
  const envRaiz = path.resolve(__dirname, '..', '..', '.env');
  if (existsSync(envRaiz)) process.loadEnvFile(envRaiz);

  const { tipo, archivo, universidad: slug } = leerArgumentos();
  const contenido = readFileSync(archivo, 'utf8');
  const prisma = new PrismaClient();
  const redis = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379', {
    maxRetriesPerRequest: 1,
  });

  try {
    const universidad = await prisma.universidad.findUnique({ where: { slug } });
    if (!universidad) throw new ErrorUso(`No existe la universidad "${slug}".`);

    const ultima = await prisma.documentoLegal.findFirst({
      where: { universidadId: universidad.id, tipo },
      orderBy: { version: 'desc' },
      select: { version: true, contenido: true },
    });
    if (ultima?.contenido === contenido) {
      throw new ErrorUso(
        `El archivo es igual a la versión ${ultima.version}: no hay nada que publicar.`,
      );
    }

    const version = (ultima?.version ?? 0) + 1;
    await prisma.documentoLegal.create({
      data: {
        universidadId: universidad.id,
        tipo,
        version,
        titulo: tituloDeMarkdown(contenido, tipo),
        contenido,
        publicadoAt: new Date(),
      },
    });
    await redis.del(claveVigentes(universidad.id));

    console.log(
      `Publicada la versión ${version} de "${tipo}" para ${universidad.siglas}. ` +
        'Se pedirá aceptarla en la próxima sesión de cada persona.',
    );
    console.log(
      'Si usas Cloudflare delante de la API, purga /api/v1/documentos-legales/vigentes (caché de 10 min).',
    );
  } finally {
    await prisma.$disconnect();
    redis.disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(`✖ ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
