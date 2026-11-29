import { Injectable } from '@nestjs/common';
import type { Prisma, TipoConsentimiento } from '@prisma/client';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import type { VersionesAceptadas } from '../domain/consentimientos';

type Cliente = PrismaService | Prisma.TransactionClient;

export interface FilaConsentimiento {
  universidadId: string;
  usuarioId: string;
  tipo: TipoConsentimiento;
  /** `null` en el consentimiento del tutor. */
  documentoId: string | null;
  versionDocumento: string;
  ip: string | null;
  emailTutor: string | null;
}

/** Tabla de solo inserción: aceptar una versión nueva añade filas y nunca modifica las anteriores. */
@Injectable()
export class ConsentimientosRepository {
  constructor(private readonly prisma: PrismaService) {}

  async insertarVarios(filas: FilaConsentimiento[], cliente: Cliente = this.prisma): Promise<void> {
    if (filas.length === 0) return;
    await cliente.consentimiento.createMany({ data: filas });
  }

  /** Última versión aceptada de términos y privacidad, según el documento al que apunta cada fila. */
  async ultimasAceptadas(usuarioId: string): Promise<VersionesAceptadas> {
    const filas = await this.prisma.consentimiento.findMany({
      where: { usuarioId, tipo: { in: ['terminos', 'privacidad'] }, documentoId: { not: null } },
      select: { tipo: true, documento: { select: { version: true } } },
    });
    const aceptadas: VersionesAceptadas = {};
    for (const { tipo, documento } of filas) {
      if (!documento || tipo === 'tutor') continue;
      aceptadas[tipo] = Math.max(aceptadas[tipo] ?? 0, documento.version);
    }
    return aceptadas;
  }
}
