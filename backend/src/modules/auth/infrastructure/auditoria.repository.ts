import { Injectable } from '@nestjs/common';
import type { AccionAuditoria, Prisma } from '@prisma/client';
import { PrismaService } from '../../../shared/prisma/prisma.service';

export type ClienteAuditoria = PrismaService | Prisma.TransactionClient;

export interface FilaAuditoria {
  accion: AccionAuditoria;
  universidadId?: string | null;
  usuarioId?: string | null;
  entidad?: string | null;
  entidadId?: string | null;
  cambios: Prisma.InputJsonObject;
  ip?: string | null;
  requestId?: string | null;
}

/** Tabla de solo inserción: no hay métodos para modificar ni borrar. */
@Injectable()
export class AuditoriaRepository {
  constructor(private readonly prisma: PrismaService) {}

  async insertar(fila: FilaAuditoria, cliente: ClienteAuditoria = this.prisma): Promise<void> {
    await cliente.auditoria.create({ data: fila });
  }
}
