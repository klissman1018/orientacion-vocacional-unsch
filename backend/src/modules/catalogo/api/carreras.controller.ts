import { Controller, Get, Query } from '@nestjs/common';
import { ApiOkResponse, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Matches, Max, Min } from 'class-validator';
import { Public } from '../../../shared/auth/decoradores';
import { PoliticaCache } from '../../../shared/auth/politica-cache.decorator';
import { CatalogoService, type PaginaOpciones } from '../application/catalogo.service';

export class OpcionesCarrerasQuery {
  @ApiPropertyOptional({ example: 'unsch', description: 'Slug de la universidad' })
  @IsOptional()
  @Matches(/^[a-z0-9-]{2,40}$/, { message: 'La universidad no es válida.' })
  universidad?: string;

  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'La página debe ser un número entero.' })
  @Min(1, { message: 'La página empieza en 1.' })
  pagina = 1;

  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'El tamaño debe ser un número entero.' })
  @Min(1, { message: 'El tamaño va de 1 a 100.' })
  @Max(100, { message: 'El tamaño va de 1 a 100.' })
  tamano = 100;
}

@ApiTags('catalogo')
@Controller('carreras')
export class CarrerasController {
  constructor(private readonly catalogo: CatalogoService) {}

  /** Carreras activas para los selectores del registro y del perfil. */
  @Get('opciones')
  @Public()
  @PoliticaCache({ edge: 300, swr: 60 })
  @ApiOkResponse({ description: 'Página de carreras activas ordenadas por nombre' })
  opciones(@Query() query: OpcionesCarrerasQuery): Promise<PaginaOpciones> {
    return this.catalogo.opcionesCarreras(query.universidad, query.pagina, query.tamano);
  }
}
