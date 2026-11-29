import { Body, Controller, Get, HttpCode, HttpStatus, Post, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiOkResponse,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { IsOptional, Matches } from 'class-validator';
import { PermitirPendientes, Public, Roles, UsuarioActual } from '../../../shared/auth/decoradores';
import { PoliticaCache } from '../../../shared/auth/politica-cache.decorator';
import { TODOS_LOS_ROLES, type UsuarioActualDto } from '../../../shared/auth/tipos';
import { ConsentimientosService } from '../application/consentimientos.service';
import {
  DocumentosLegalesService,
  type VigentesPublicos,
} from '../application/documentos-legales.service';
import type { Sesion } from '../application/sesion.service';
import { AceptarConsentimientosDto } from './dto/aceptar-consentimientos.dto';
import { SesionDto } from './dto/sesion.dto';

export class VigentesQuery {
  @ApiPropertyOptional({ example: 'unsch', description: 'Por defecto, UNIVERSIDAD_POR_DEFECTO' })
  @IsOptional()
  @Matches(/^[a-z0-9-]{2,40}$/, { message: 'La universidad no es válida.' })
  universidad?: string;
}

@ApiTags('legal')
@Controller()
export class LegalController {
  constructor(
    private readonly documentos: DocumentosLegalesService,
    private readonly consentimientos: ConsentimientosService,
  ) {}

  /** Términos y privacidad vigentes; se leen sin sesión (FR-008). */
  @Get('documentos-legales/vigentes')
  @Public()
  @PoliticaCache({ edge: 600, swr: 60 })
  @ApiOkResponse({ description: '{ terminos, privacidad } con versión, título, contenido y fecha' })
  vigentes(@Query() query: VigentesQuery): Promise<VigentesPublicos> {
    return this.documentos.vigentesPublicos(query.universidad);
  }

  /**
   * Acepta las versiones vigentes (FR-009). Responde la sesión con un access token nuevo sin
   * pendientes, para continuar sin volver a ingresar (ver contracts/api-v1.md).
   */
  @Post('consentimientos')
  @Roles(...TODOS_LOS_ROLES)
  @PermitirPendientes()
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOkResponse({ type: SesionDto })
  @ApiConflictResponse({ description: 'version_desactualizada' })
  aceptar(
    @UsuarioActual() usuario: UsuarioActualDto,
    @Body() versiones: AceptarConsentimientosDto,
  ): Promise<Sesion> {
    return this.consentimientos.aceptar(usuario, versiones);
  }
}
