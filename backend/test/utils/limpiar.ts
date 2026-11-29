import type { PrismaService } from '../../src/shared/prisma/prisma.service';
import type { RedisService } from '../../src/shared/redis/redis.service';

const SLUG_SEMBRADO = 'unsch';

/**
 * Deja la BD de pruebas como recién sembrada: borra los usuarios y todo lo que cuelga de ellos,
 * y los datos de otras universidades o de versiones legales nuevas. Conserva UNSCH, sus carreras
 * y los documentos v1. También vacía Redis (`FLUSHDB`).
 */
export async function limpiar(prisma: PrismaService, redis: RedisService): Promise<void> {
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "auditoria", "refresh_tokens", "consentimientos", "perfiles", "usuarios" RESTART IDENTITY CASCADE',
  );
  await prisma.$executeRaw`
    DELETE FROM "documentos_legales" d
    USING "universidades" u
    WHERE d."universidad_id" = u."id" AND (u."slug" <> ${SLUG_SEMBRADO} OR d."version" > 1)`;
  await prisma.$executeRaw`
    DELETE FROM "carreras" c
    USING "universidades" u
    WHERE c."universidad_id" = u."id" AND u."slug" <> ${SLUG_SEMBRADO}`;
  await prisma.$executeRaw`DELETE FROM "universidades" WHERE "slug" <> ${SLUG_SEMBRADO}`;
  await redis.cliente.flushdb();
}
