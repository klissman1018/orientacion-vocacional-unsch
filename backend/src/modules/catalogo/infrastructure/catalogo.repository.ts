import { Injectable } from '@nestjs/common';
import type { AreaAcademica } from '@prisma/client';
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
}
