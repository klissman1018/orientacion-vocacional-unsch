import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Roles, UsuarioActual } from '../../../shared/auth/decoradores';
import type { UsuarioActualDto } from '../../../shared/auth/tipos';
import { AuthFacade, type PaginaUsuarios, type UsuarioListado } from '../../auth';
import { CrearUsuarioDto } from './dto/crear-usuario.dto';
import { ListarUsuariosQuery } from './dto/listar-usuarios.query';
import { PasswordTemporalDto } from './dto/password-temporal.dto';

/** Gestión de usuarios de la universidad del administrador (US5). Solo habla con `AuthFacade`. */
@ApiTags('administracion')
@ApiBearerAuth()
@Controller('admin/usuarios')
@Roles('administrador')
export class UsuariosAdminController {
  constructor(private readonly auth: AuthFacade) {}

  @Get()
  @ApiOkResponse({ description: '{ items, pagina, tamano, total } sin datos sensibles del perfil' })
  listar(
    @UsuarioActual() actor: UsuarioActualDto,
    @Query() consulta: ListarUsuariosQuery,
  ): Promise<PaginaUsuarios> {
    const { q, rol, estado, pagina, tamano } = consulta;
    return this.auth.listarUsuarios(actor, { q, rol, estado }, pagina, tamano);
  }

  @Post()
  @ApiCreatedResponse({ description: 'El usuario creado, como en el listado' })
  @ApiConflictResponse({ description: 'correo_registrado' })
  crear(
    @UsuarioActual() actor: UsuarioActualDto,
    @Body() datos: CrearUsuarioDto,
  ): Promise<UsuarioListado> {
    return this.auth.crearPersonal(actor, datos);
  }

  @Post(':id/suspender')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ description: 'El usuario, ya suspendido' })
  @ApiNotFoundResponse({ description: 'no_encontrado (también si es de otra universidad)' })
  @ApiConflictResponse({
    description:
      'no_puede_suspenderse_a_si_mismo · ultimo_administrador · transicion_estado_invalida',
  })
  suspender(
    @UsuarioActual() actor: UsuarioActualDto,
    @Param('id') id: string,
  ): Promise<UsuarioListado> {
    return this.auth.suspender(actor, id);
  }

  @Post(':id/reactivar')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ description: 'El usuario, ya activo' })
  @ApiConflictResponse({ description: 'transicion_estado_invalida' })
  reactivar(
    @UsuarioActual() actor: UsuarioActualDto,
    @Param('id') id: string,
  ): Promise<UsuarioListado> {
    return this.auth.reactivar(actor, id);
  }

  @Post(':id/password-temporal')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({ description: 'Revoca sus sesiones y le obliga a cambiarla' })
  @ApiConflictResponse({ description: 'conflicto (sobre uno mismo se usa PUT /auth/password)' })
  async asignarPasswordTemporal(
    @UsuarioActual() actor: UsuarioActualDto,
    @Param('id') id: string,
    @Body() datos: PasswordTemporalDto,
  ): Promise<void> {
    await this.auth.asignarPasswordTemporal(actor, id, datos.passwordTemporal);
  }
}
