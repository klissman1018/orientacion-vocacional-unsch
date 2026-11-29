import { Injectable } from '@nestjs/common';
import type { Perfil, Prisma } from '@prisma/client';
import { PrismaService } from '../../../shared/prisma/prisma.service';

type Cliente = PrismaService | Prisma.TransactionClient;

export type PerfilConCarrera = Perfil & { carrera: { id: string; nombre: string } | null };

/** Campos editables; `null` borra el campo y `undefined` lo deja como está. */
export interface CambiosPerfil {
  nombres?: string | null;
  apellidos?: string | null;
  colegioProcedencia?: string | null;
  carreraId?: string | null;
  ciclo?: number | null;
  preferencias?: Prisma.InputJsonObject | null;
}

const INCLUIR = { carrera: { select: { id: true, nombre: true } } } as const;

@Injectable()
export class PerfilesRepository {
  constructor(private readonly prisma: PrismaService) {}

  obtener(usuarioId: string, cliente: Cliente = this.prisma): Promise<PerfilConCarrera | null> {
    return cliente.perfil.findUnique({ where: { usuarioId }, include: INCLUIR });
  }

  /** Actualiza solo los campos presentes en `cambios` (guardado por partes, FR-024). */
  actualizarParcial(
    usuarioId: string,
    cambios: CambiosPerfil,
    cliente: Cliente = this.prisma,
  ): Promise<PerfilConCarrera> {
    const { preferencias, ...resto } = cambios;
    const data: Prisma.PerfilUncheckedUpdateInput = Object.fromEntries(
      Object.entries(resto).filter(([, valor]) => valor !== undefined),
    );
    if (preferencias !== undefined) data.preferencias = preferencias ?? {};
    return cliente.perfil.update({ where: { usuarioId }, data, include: INCLUIR });
  }
}
