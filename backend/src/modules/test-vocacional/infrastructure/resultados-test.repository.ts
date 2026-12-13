import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import type { Puntajes } from '../domain/calculo-riasec';

type Cliente = PrismaService | Prisma.TransactionClient;

export interface ResultadoGuardado {
  versionCuestionario: string;
  puntajes: Puntajes;
  codigo: string;
  completadoAt: Date;
}

export interface NuevoResultado extends ResultadoGuardado {
  usuarioId: string;
  universidadId: string;
  respuestas: number[];
}

/** Un único resultado por usuario: guardar reemplaza el anterior (FR-009, sin historial). */
@Injectable()
export class ResultadosTestRepository {
  constructor(private readonly prisma: PrismaService) {}

  async reemplazar(datos: NuevoResultado, cliente: Cliente = this.prisma): Promise<void> {
    const { usuarioId, ...resto } = datos;
    const fila = { ...resto, puntajes: resto.puntajes as unknown as Prisma.InputJsonObject };
    await cliente.resultadoTest.upsert({
      where: { usuarioId },
      create: { usuarioId, ...fila },
      update: fila,
    });
  }

  /** El resultado del usuario dentro de su universidad, sin las respuestas. */
  async buscar(usuarioId: string, universidadId: string): Promise<ResultadoGuardado | null> {
    const fila = await this.prisma.resultadoTest.findFirst({
      where: { usuarioId, universidadId },
      select: { versionCuestionario: true, puntajes: true, codigo: true, completadoAt: true },
    });
    return fila && { ...fila, puntajes: fila.puntajes as unknown as Puntajes };
  }
}
