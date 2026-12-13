import { Injectable } from '@nestjs/common';
import type { AreaAcademica, DimensionRiasec } from '@prisma/client';
import { PrismaService } from '../../../shared/prisma/prisma.service';

export interface UniversidadResumen {
  id: string;
  slug: string;
  nombre: string;
}

export interface OpcionCarrera {
  id: string;
  nombre: string;
  areaAcademica: AreaAcademica;
}

/** Carrera activa con su perfil RIASEC completo (F05b): pesos de 0 a 1. */
export interface PerfilRiasecCarrera {
  id: string;
  nombre: string;
  pesos: Record<DimensionRiasec, number>;
}

const DIMENSIONES_RIASEC: readonly DimensionRiasec[] = ['R', 'I', 'A', 'S', 'E', 'C'];

@Injectable()
export class CatalogoRepository {
  constructor(private readonly prisma: PrismaService) {}

  buscarUniversidadActiva(slug: string): Promise<UniversidadResumen | null> {
    return this.prisma.universidad.findFirst({
      where: { slug, activa: true },
      select: { id: true, slug: true, nombre: true },
    });
  }

  /** Carreras activas ordenadas por nombre, paginadas, y el total (una sola transacción). */
  async listarCarrerasActivas(
    universidadId: string,
    desde: number,
    cantidad: number,
  ): Promise<{ items: OpcionCarrera[]; total: number }> {
    const where = { universidadId, activa: true };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.carrera.findMany({
        where,
        select: { id: true, nombre: true, areaAcademica: true },
        orderBy: [{ nombre: 'asc' }, { id: 'asc' }],
        skip: desde,
        take: cantidad,
      }),
      this.prisma.carrera.count({ where }),
    ]);
    return { items, total };
  }

  async existeCarreraActiva(universidadId: string, carreraId: string): Promise<boolean> {
    const carrera = await this.prisma.carrera.findFirst({
      where: { id: carreraId, universidadId, activa: true },
      select: { id: true },
    });
    return carrera !== null;
  }

  /** Carreras activas con sus 6 pesos RIASEC; las que no tienen el perfil completo se omiten. */
  async perfilesRiasec(universidadId: string): Promise<PerfilRiasecCarrera[]> {
    const carreras = await this.prisma.carrera.findMany({
      where: { universidadId, activa: true },
      select: { id: true, nombre: true, dimensiones: { select: { dimension: true, peso: true } } },
      orderBy: [{ nombre: 'asc' }, { id: 'asc' }],
    });
    return carreras
      .filter((c) => DIMENSIONES_RIASEC.every((d) => c.dimensiones.some((x) => x.dimension === d)))
      .map((c) => ({
        id: c.id,
        nombre: c.nombre,
        pesos: Object.fromEntries(
          c.dimensiones.map((x) => [x.dimension, x.peso.toNumber()]),
        ) as Record<DimensionRiasec, number>,
      }));
  }
}
