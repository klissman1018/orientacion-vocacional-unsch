import { Body, Controller, Get, Headers, HttpCode, HttpStatus, Post, Res } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import type { Response } from 'express';
import {
  PermitirPendientes,
  PermitirScope,
  Public,
  Roles,
  UsuarioActual,
} from '../../../shared/auth/decoradores';
import { ponerCookieRefresh } from '../../../shared/auth/cookie-refresh';
import { TODOS_LOS_ROLES, type UsuarioActualDto } from '../../../shared/auth/tipos';
import { Configuracion } from '../../../shared/config/configuracion';
import { LimiteDeRuta } from '../../../shared/limites/limites';
import { RegistrarService } from '../application/registrar.service';
import { type Sesion, SesionService, type UsuarioSesion } from '../application/sesion.service';
import { RegistroDto } from './dto/registro.dto';
import { SesionDto } from './dto/sesion.dto';
import { UsuarioSesionDto } from './dto/usuario-sesion.dto';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly registrarServicio: RegistrarService,
    private readonly sesiones: SesionService,
    private readonly config: Configuracion,
  ) {}

  /** Registro de postulante o estudiante con consentimiento (US1). Deja la sesión iniciada. */
  @Post('registro')
  @Public()
  @LimiteDeRuta('registro')
  @HttpCode(HttpStatus.CREATED)
  @ApiCreatedResponse({ type: SesionDto, description: 'Cuenta creada; cookie `rt` en Set-Cookie' })
  @ApiConflictResponse({
    description: 'correo_registrado · eliminacion_en_curso · version_desactualizada',
  })
  @ApiUnprocessableEntityResponse({
    description: 'validacion · menor_de_14 · tutor_requerido · rol_no_permitido',
  })
  @ApiTooManyRequestsResponse({ description: 'Más de 10 registros por minuto desde la misma IP' })
  async registrar(
    @Body() datos: RegistroDto,
    @Headers('user-agent') userAgent: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<Sesion> {
    const { sesion, refreshToken } = await this.registrarServicio.registrar(datos, userAgent);
    ponerCookieRefresh(res, refreshToken, this.config);
    return sesion;
  }

  /** Datos de la sesión actual, también con pendientes o con scope de cancelar la eliminación. */
  @Get('sesion')
  @Roles(...TODOS_LOS_ROLES)
  @PermitirPendientes()
  @PermitirScope('cancelar_eliminacion')
  @ApiBearerAuth()
  @ApiOkResponse({ type: UsuarioSesionDto })
  sesion(@UsuarioActual() usuario: UsuarioActualDto): Promise<UsuarioSesion> {
    return this.sesiones.construirUsuarioSesion(usuario.sub);
  }
}
