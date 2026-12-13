import { Injectable } from '@nestjs/common';
import { CacheService } from '../../../shared/cache/cache.service';
import { Configuracion } from '../../../shared/config/configuracion';
import { CodigoError } from '../../../shared/errores/codigos';
import { ProblemaException } from '../../../shared/errores/problema.exception';
import {
  type PerfilRiasecCarrera,
  CatalogoRepository,
  type OpcionCarrera,
  type UniversidadResumen,
} from '../infrastructure/catalogo.repository';

export interface PaginaOpciones {
  items: OpcionCarrera[];
  pagina: number;
  tamano: number;
  total: number;
}

/** 5 minutos en Redis (contracts/api-v1.md). */
export const TTL_OPCIONES_SEG = 300;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const claveOpciones = (slug: string, pagina: number, tamano: number): string =>
  `catalogo:${slug}:opciones:p${pagina}:t${tamano}`;

@Injectable()
export class CatalogoService {
  constructor(
    private readonly repositorio: CatalogoRepository,
    private readonly cache: CacheService,
    private readonly config: Configuracion,
  ) {}

  /** Universidad activa por slug; sin slug, la de `UNIVERSIDAD_POR_DEFECTO`. */
  resolverUniversidad(slug?: string): Promise<UniversidadResumen | null> {
    return this.repositorio.buscarUniversidadActiva(slug ?? this.config.UNIVERSIDAD_POR_DEFECTO);
  }

  /** Carreras activas para los selectores, con caché en Redis. 404 si la universidad no existe. */
  async opcionesCarreras(
    slug: string | undefined,
    pagina: number,
    tamano: number,
  ): Promise<PaginaOpciones> {
    const universidad = await this.resolverUniversidad(slug);
    if (!universidad) throw new ProblemaException(CodigoError.NoEncontrado);

    return this.cache.obtenerOCalcular(
      claveOpciones(universidad.slug, pagina, tamano),
      TTL_OPCIONES_SEG,
      async () => {
        const { items, total } = await this.repositorio.listarCarrerasActivas(
          universidad.id,
          (pagina - 1) * tamano,
          tamano,
        );
        return { items, pagina, tamano, total };
      },
    );
  }

  /** `true` si la carrera existe, está activa y es de esa universidad. */
  async validarCarrera(universidadId: string, carreraId: string): Promise<boolean> {
    if (!UUID.test(carreraId)) return false;
    return this.repositorio.existeCarreraActiva(universidadId, carreraId);
  }

  /** Perfil RIASEC de las carreras activas (F05b). Sin caché: lo usa una petición autenticada. */
  perfilesRiasec(universidadId: string): Promise<PerfilRiasecCarrera[]> {
    return this.repositorio.perfilesRiasec(universidadId);
  }
}
