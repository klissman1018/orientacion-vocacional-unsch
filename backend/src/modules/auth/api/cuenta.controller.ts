import { Body, Controller, Headers, HttpCode, HttpStatus, Post, Res } from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import type { Response } from 'express';
import {
  PermitirPendientes,
  PermitirScope,
  Roles,
  UsuarioActual,
} from '../../../shared/auth/decoradores';
import { borrarCookieRefresh, ponerCookieRefresh } from '../../../shared/auth/cookie-refresh';
import { TODOS_LOS_ROLES, type UsuarioActualDto } from '../../../shared/auth/tipos';
import { Configuracion } from '../../../shared/config/configuracion';
import { CancelarEliminacionService } from '../application/cancelar-eliminacion.service';
import type { Sesion } from '../application/sesion.service';
import { SolicitarEliminacionService } from '../application/solicitar-eliminacion.service';
import { COOKIE_BORRADA, COOKIE_RT } from './dto/cookie-rt';
import { SesionDto } from './dto/sesion.dto';
import { EliminacionSolicitadaDto, SolicitarEliminacionDto } from './dto/solicitar-eliminacion.dto';

/** Eliminación de la propia cuenta con periodo de gracia (US6, FR-030 a FR-032). */
@ApiTags('cuenta')
@ApiBearerAuth()
@Controller('cuenta/eliminacion')
export class CuentaController {
  constructor(
    private readonly solicitarServicio: SolicitarEliminacionService,
    private readonly cancelarServicio: CancelarEliminacionService,
    private readonly config: Configuracion,
  ) {}

  /** Pasa la cuenta a `pendiente_eliminacion`, cierra todas las sesiones y borra la cookie. */
  @Post()
  @Roles(...TODOS_LOS_ROLES)
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiAcceptedResponse({
    type: EliminacionSolicitadaDto,
    description: 'Cookie `rt` borrada',
    headers: COOKIE_BORRADA,
  })
  @ApiUnprocessableEntityResponse({ description: 'password_actual_incorrecta · validacion' })
  @ApiConflictResponse({ description: 'ultimo_administrador' })
  async solicitar(
    @UsuarioActual() usuario: UsuarioActualDto,
    @Body() datos: SolicitarEliminacionDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<EliminacionSolicitadaDto> {
    const { fechaAnonimizacion } = await this.solicitarServicio.solicitar(usuario, datos.password);
    borrarCookieRefresh(res, this.config);
    return { fechaAnonimizacion: fechaAnonimizacion.toISOString() };
  }

  /** Con el token restringido del inicio de sesión: la cuenta vuelve a estar activa. */
  @Post('cancelar')
  @Roles(...TODOS_LOS_ROLES)
  @PermitirScope('cancelar_eliminacion')
  @PermitirPendientes()
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({
    type: SesionDto,
    description: 'Sesión normal; cookie `rt` en Set-Cookie',
    headers: COOKIE_RT,
  })
  @ApiConflictResponse({ description: 'eliminacion_no_pendiente' })
  async cancelar(
    @UsuarioActual() usuario: UsuarioActualDto,
    @Headers('user-agent') userAgent: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<Sesion> {
    const { sesion, refreshToken } = await this.cancelarServicio.cancelar(usuario, userAgent);
    ponerCookieRefresh(res, refreshToken, this.config);
    return sesion;
  }
}
