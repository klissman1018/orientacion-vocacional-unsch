import { Module } from '@nestjs/common';
import { CarrerasController } from './api/carreras.controller';
import { CatalogoFacade } from './application/catalogo.facade';
import { CatalogoService } from './application/catalogo.service';
import { CatalogoRepository } from './infrastructure/catalogo.repository';

/** Catálogo mínimo de F01: universidades y carreras para los selectores. F02 lo amplía. */
@Module({
  controllers: [CarrerasController],
  providers: [CatalogoRepository, CatalogoService, CatalogoFacade],
  exports: [CatalogoFacade],
})
export class CatalogoModule {}
