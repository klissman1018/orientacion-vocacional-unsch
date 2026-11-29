import { Injectable } from '@nestjs/common';
import type { MotivoRevocacion, Prisma, RefreshToken } from '@prisma/client';
import { v7 as uuidv7 } from 'uuid';
import { PrismaService } from '../../../shared/prisma/prisma.service';

type Cliente = PrismaService | Prisma.TransactionClient;

export interface DatosNuevaFamilia {
  usuarioId: string;
  tokenHash: string;
  expiraAt: Date;
  familiaExpiraAt: Date;
  userAgent?: string | null;
}

export interface DatosRotacion {
  /** Token presentado en `/auth/refresh`. */
  actual: Pick<RefreshToken, 'id' | 'usuarioId' | 'familiaId' | 'familiaExpiraAt'>;
  tokenHash: string;
  expiraAt: Date;
  userAgent?: string | null;
}

export type ResultadoRotacion =
  { resultado: 'rotado'; nuevo: RefreshToken } | { resultado: 'reutilizado' };

const LARGO_MAXIMO_USER_AGENT = 200;

const truncarUserAgent = (ua?: string | null): string | null =>
  ua ? ua.slice(0, LARGO_MAXIMO_USER_AGENT) : null;

/** Familias de refresh tokens con rotación y detección de reutilización (research R-03). */
@Injectable()
export class RefreshTokensRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Inicia una sesión: crea la familia (`familiaId` = `sid`) con su primer token. */
  async crearFamilia(
    datos: DatosNuevaFamilia,
    cliente: Cliente = this.prisma,
  ): Promise<RefreshToken> {
    return cliente.refreshToken.create({
      data: {
        usuarioId: datos.usuarioId,
        familiaId: uuidv7(),
        tokenHash: datos.tokenHash,
        expiraAt: datos.expiraAt,
        familiaExpiraAt: datos.familiaExpiraAt,
        userAgent: truncarUserAgent(datos.userAgent),
      },
    });
  }

  buscarPorHash(tokenHash: string): Promise<RefreshToken | null> {
    return this.prisma.refreshToken.findUnique({ where: { tokenHash } });
  }

  /**
   * Revoca el token actual y emite el siguiente de la misma familia. El `UPDATE … WHERE id AND
   * revocado_at IS NULL` es atómico: si dos peticiones rotan el mismo token, solo una gana y la
   * otra recibe `reutilizado` (y quien llama revoca la familia).
   */
  async rotar(datos: DatosRotacion): Promise<ResultadoRotacion> {
    const nuevoId = uuidv7();
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.refreshToken.updateMany({
        where: { id: datos.actual.id, revocadoAt: null },
        data: { revocadoAt: new Date(), revocadoMotivo: 'rotacion', reemplazadoPorId: nuevoId },
      });
      if (count === 0) return { resultado: 'reutilizado' } as const;

      const nuevo = await tx.refreshToken.create({
        data: {
          id: nuevoId,
          usuarioId: datos.actual.usuarioId,
          familiaId: datos.actual.familiaId,
          tokenHash: datos.tokenHash,
          expiraAt: datos.expiraAt,
          familiaExpiraAt: datos.actual.familiaExpiraAt,
          userAgent: truncarUserAgent(datos.userAgent),
        },
      });
      return { resultado: 'rotado', nuevo } as const;
    });
  }

  /** Revoca todos los tokens vigentes de una familia. Devuelve cuántos revocó. */
  async revocarFamilia(
    familiaId: string,
    motivo: MotivoRevocacion,
    cliente: Cliente = this.prisma,
  ): Promise<number> {
    const { count } = await cliente.refreshToken.updateMany({
      where: { familiaId, revocadoAt: null },
      data: { revocadoAt: new Date(), revocadoMotivo: motivo },
    });
    return count;
  }

  /**
   * Revoca todas las familias del usuario, salvo `exceptoFamilia` (la sesión actual al cambiar la
   * contraseña). Devuelve los ids de las familias revocadas, para revocar sus `sid` en Redis.
   */
  async revocarTodasDelUsuario(
    usuarioId: string,
    motivo: MotivoRevocacion,
    exceptoFamilia?: string,
    cliente: Cliente = this.prisma,
  ): Promise<string[]> {
    const where: Prisma.RefreshTokenWhereInput = {
      usuarioId,
      revocadoAt: null,
      ...(exceptoFamilia ? { familiaId: { not: exceptoFamilia } } : {}),
    };
    const familias = await cliente.refreshToken.findMany({
      where,
      distinct: ['familiaId'],
      select: { familiaId: true },
    });
    await cliente.refreshToken.updateMany({
      where,
      data: { revocadoAt: new Date(), revocadoMotivo: motivo },
    });
    return familias.map((f) => f.familiaId);
  }

  /** Borra los tokens vencidos antes de `antesDe` (limpieza diaria del worker). */
  async borrarVencidos(antesDe: Date): Promise<number> {
    const { count } = await this.prisma.refreshToken.deleteMany({
      where: { expiraAt: { lt: antesDe } },
    });
    return count;
  }
}
