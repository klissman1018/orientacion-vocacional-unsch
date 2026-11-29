import { Injectable } from '@nestjs/common';
import type { TipoDocumentoLegal } from '@prisma/client';
import { CacheService } from '../../../shared/cache/cache.service';
import { CodigoError } from '../../../shared/errores/codigos';
import { ProblemaException } from '../../../shared/errores/problema.exception';
import { CatalogoFacade } from '../../catalogo';
import type { VersionDocumento } from '../domain/consentimientos';
import {
  DocumentosLegalesRepository,
  TIPOS_DOCUMENTO,
} from '../infrastructure/documentos-legales.repository';
import { claveVigentes, tituloDeMarkdown, TTL_VIGENTES_SEG } from './documentos-legales.cache';

/** Documento vigente tal como se guarda en la caché (fechas en ISO 8601). */
export interface DocumentoVigente {
  id: string;
  version: number;
  titulo: string;
  contenido: string;
  publicadoAt: string;
}

export type Vigentes = Partial<Record<TipoDocumentoLegal, DocumentoVigente>>;

/** Respuesta pública de `GET /documentos-legales/vigentes` (sin ids internos). */
export type VigentesPublicos = Partial<Record<TipoDocumentoLegal, Omit<DocumentoVigente, 'id'>>>;

@Injectable()
export class DocumentosLegalesService {
  constructor(
    private readonly repositorio: DocumentosLegalesRepository,
    private readonly cache: CacheService,
    private readonly catalogo: CatalogoFacade,
  ) {}

  /** Vigentes de una universidad, con caché en Redis de 10 minutos. */
  vigentes(universidadId: string): Promise<Vigentes> {
    return this.cache.obtenerOCalcular(claveVigentes(universidadId), TTL_VIGENTES_SEG, async () => {
      const filas = await this.repositorio.vigentes(universidadId);
      const resultado: Vigentes = {};
      for (const tipo of TIPOS_DOCUMENTO) {
        const fila = filas[tipo];
        if (fila) {
          resultado[tipo] = {
            id: fila.id,
            version: fila.version,
            titulo: fila.titulo,
            contenido: fila.contenido,
            publicadoAt: fila.publicadoAt.toISOString(),
          };
        }
      }
      return resultado;
    });
  }

  /** Para el endpoint público: por slug (o la universidad por defecto); 404 si no existe. */
  async vigentesPublicos(slug?: string): Promise<VigentesPublicos> {
    const universidad = await this.catalogo.resolverUniversidad(slug);
    if (!universidad) throw new ProblemaException(CodigoError.NoEncontrado);
    const vigentes = await this.vigentes(universidad.id);
    const publicos: VigentesPublicos = {};
    for (const tipo of TIPOS_DOCUMENTO) {
      const documento = vigentes[tipo];
      if (documento) {
        const { id: _id, ...resto } = documento;
        publicos[tipo] = resto;
      }
    }
    return publicos;
  }

  /** Versiones vigentes, en el formato del dominio. */
  async versionesVigentes(universidadId: string): Promise<VersionDocumento[]> {
    const vigentes = await this.vigentes(universidadId);
    return TIPOS_DOCUMENTO.flatMap((tipo) => {
      const documento = vigentes[tipo];
      return documento ? [{ tipo, version: documento.version }] : [];
    });
  }

  /**
   * Publica la siguiente versión de un documento e invalida la caché, para que la próxima
   * sesión pida aceptarla (FR-009). Devuelve el número de versión creado.
   */
  async publicar(
    universidadId: string,
    tipo: TipoDocumentoLegal,
    contenido: string,
    opciones: { titulo?: string; publicadoAt?: Date } = {},
  ): Promise<number> {
    const version = (await this.repositorio.ultimaVersion(universidadId, tipo)) + 1;
    await this.repositorio.crear({
      universidadId,
      tipo,
      version,
      titulo: opciones.titulo ?? tituloDeMarkdown(contenido, tipo),
      contenido,
      publicadoAt: opciones.publicadoAt ?? new Date(),
    });
    await this.invalidar(universidadId);
    return version;
  }

  invalidar(universidadId: string): Promise<number> {
    return this.cache.invalidar(claveVigentes(universidadId));
  }
}
