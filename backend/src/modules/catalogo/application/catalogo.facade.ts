import { Injectable } from '@nestjs/common';
import type { UniversidadResumen } from '../infrastructure/catalogo.repository';
import { CatalogoService } from './catalogo.service';

/** Lo único del catálogo que pueden usar otros módulos (principio I). */
@Injectable()
export class CatalogoFacade {
  constructor(private readonly catalogo: CatalogoService) {}

  resolverUniversidad(slug?: string): Promise<UniversidadResumen | null> {
    return this.catalogo.resolverUniversidad(slug);
  }

  validarCarrera(universidadId: string, carreraId: string): Promise<boolean> {
    return this.catalogo.validarCarrera(universidadId, carreraId);
  }
}
