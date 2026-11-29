import { Injectable } from '@nestjs/common';
import type { DocumentoLegal, TipoDocumentoLegal } from '@prisma/client';
import { PrismaService } from '../../../shared/prisma/prisma.service';

export const TIPOS_DOCUMENTO: readonly TipoDocumentoLegal[] = ['terminos', 'privacidad'];

export type DocumentosVigentes = Partial<Record<TipoDocumentoLegal, DocumentoLegal>>;

@Injectable()
export class DocumentosLegalesRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Por tipo, la versión mayor ya publicada (`publicado_at <= now()`), research R-13. */
  async vigentes(universidadId: string, ahora = new Date()): Promise<DocumentosVigentes> {
    const filas = await Promise.all(
      TIPOS_DOCUMENTO.map((tipo) =>
        this.prisma.documentoLegal.findFirst({
          where: { universidadId, tipo, publicadoAt: { lte: ahora } },
          orderBy: { version: 'desc' },
        }),
      ),
    );
    return Object.fromEntries(
      filas.filter((f): f is DocumentoLegal => f !== null).map((f) => [f.tipo, f]),
    ) as DocumentosVigentes;
  }

  /** Versión mayor existente de un tipo (publicada o programada), para numerar la siguiente. */
  async ultimaVersion(universidadId: string, tipo: TipoDocumentoLegal): Promise<number> {
    const ultima = await this.prisma.documentoLegal.findFirst({
      where: { universidadId, tipo },
      orderBy: { version: 'desc' },
      select: { version: true },
    });
    return ultima?.version ?? 0;
  }

  crear(datos: {
    universidadId: string;
    tipo: TipoDocumentoLegal;
    version: number;
    titulo: string;
    contenido: string;
    publicadoAt: Date;
  }): Promise<DocumentoLegal> {
    return this.prisma.documentoLegal.create({ data: datos });
  }
}
