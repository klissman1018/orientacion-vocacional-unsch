import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
  Put,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCookieAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import {
  PermitirPendientes,
  PermitirScope,
  Public,
  Roles,
  UsuarioActual,
} from '../../../shared/auth/decoradores';
import {
  borrarCookieRefresh,
  leerCookieRefresh,
  ponerCookieRefresh,
} from '../../../shared/auth/cookie-refresh';
import { OrigenGuard } from '../../../shared/auth/origen.guard';
import { TODOS_LOS_ROLES, type UsuarioActualDto } from '../../../shared/auth/tipos';
import { Configuracion } from '../../../shared/config/configuracion';
import { LimiteDeRuta } from '../../../shared/limites/limites';
import { CambiarPasswordService } from '../application/cambiar-password.service';
import { CerrarSesionService } from '../application/cerrar-sesion.service';
import { IniciarSesionService } from '../application/iniciar-sesion.service';
import { RegistrarService } from '../application/registrar.service';
import { RenovarSesionService } from '../application/renovar-sesion.service';
import { type Sesion, SesionService, type UsuarioSesion } from '../application/sesion.service';
import { CambiarPasswordDto } from './dto/cambiar-password.dto';
import { LoginDto } from './dto/login.dto';
import { RegistroDto } from './dto/registro.dto';
import { SesionDto } from './dto/sesion.dto';
import { UsuarioSesionDto } from './dto/usuario-sesion.dto';
import { COOKIE_BORRADA, COOKIE_RT } from './dto/cookie-rt';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly registrarServicio: RegistrarService,
    private readonly sesiones: SesionService,
    private readonly iniciarSesionServicio: IniciarSesionService,
    private readonly renovarSesionServicio: RenovarSesionService,
    private readonly cerrarSesionServicio: CerrarSesionService,
    private readonly cambiarPasswordServicio: CambiarPasswordService,
    private readonly config: Configuracion,
  ) {}

  /** Registro de postulante o estudiante con consentimiento (US1). Deja la sesión iniciada. */
  @Post('registro')
  @Public()
  @LimiteDeRuta('registro')
  @HttpCode(HttpStatus.CREATED)
  @ApiCreatedResponse({
    type: SesionDto,
    description: 'Cuenta creada; cookie `rt` en Set-Cookie',
    headers: COOKIE_RT,
  })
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

  /** Inicio de sesión con correo y contraseña (US2). */
  @Post('login')
  @Public()
  @LimiteDeRuta('login')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({
    type: SesionDto,
    description:
      'Cookie `rt` en Set-Cookie. Con una cuenta pendiente_eliminacion: token con scope ' +
      'cancelar_eliminacion y sin cookie',
    headers: COOKIE_RT,
  })
  @ApiUnauthorizedResponse({ description: 'credenciales_invalidas (mismo cuerpo y tiempo)' })
  @ApiForbiddenResponse({ description: 'cuenta_suspendida' })
  @ApiTooManyRequestsResponse({
    description: 'cuenta_bloqueada_temporalmente (par correo + IP o IP) con Retry-After',
  })
  async login(
    @Body() datos: LoginDto,
    @Headers('user-agent') userAgent: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<Sesion> {
    const { sesion, refreshToken } = await this.iniciarSesionServicio.iniciarSesion(
      datos,
      userAgent,
    );
    // Una cuenta pendiente de eliminación recibe solo el token restringido, sin cookie.
    if (refreshToken) ponerCookieRefresh(res, refreshToken, this.config);
    return sesion;
  }

  /** Renueva la sesión con la cookie `rt` (rotación); en 401 borra la cookie. */
  @Post('refresh')
  @Public()
  @UseGuards(OrigenGuard)
  @HttpCode(HttpStatus.OK)
  @ApiCookieAuth()
  @ApiOkResponse({
    type: SesionDto,
    description: 'Cookie `rt` nueva en Set-Cookie (rotación)',
    headers: COOKIE_RT,
  })
  @ApiUnauthorizedResponse({
    description: 'sesion_invalida (cookie borrada; también si se reutiliza un token ya rotado)',
    headers: COOKIE_BORRADA,
  })
  @ApiForbiddenResponse({ description: 'Origin no permitido' })
  async refresh(
    @Req() req: Request,
    @Headers('user-agent') userAgent: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<Sesion> {
    try {
      const { sesion, refreshToken } = await this.renovarSesionServicio.renovar(
        leerCookieRefresh(req),
        userAgent,
      );
      ponerCookieRefresh(res, refreshToken, this.config);
      return sesion;
    } catch (error) {
      borrarCookieRefresh(res, this.config);
      throw error;
    }
  }

  /** Cierra la sesión actual: no podrá volver a usarse (FR-014). Idempotente. */
  @Post('logout')
  @Roles(...TODOS_LOS_ROLES)
  @PermitirScope('cancelar_eliminacion')
  @PermitirPendientes()
  @UseGuards(OrigenGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiNoContentResponse({ description: 'Sesión cerrada y cookie borrada', headers: COOKIE_BORRADA })
  async logout(
    @UsuarioActual() usuario: UsuarioActualDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.cerrarSesionServicio.cerrar(usuario);
    borrarCookieRefresh(res, this.config);
  }

  /** Cambio de contraseña; también el obligatorio del primer ingreso (R-14). */
  @Put('password')
  @Roles(...TODOS_LOS_ROLES)
  @PermitirPendientes()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiNoContentResponse({ description: 'Contraseña cambiada; las demás sesiones se revocan' })
  @ApiUnprocessableEntityResponse({
    description: 'password_actual_incorrecta · password_igual_a_actual · validacion',
  })
  async cambiarPassword(
    @UsuarioActual() usuario: UsuarioActualDto,
    @Body() datos: CambiarPasswordDto,
  ): Promise<void> {
    await this.cambiarPasswordServicio.cambiar(usuario, datos);
  }
}
