import { Body, Controller, Get, HttpCode, HttpStatus, Patch, Post } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import { Roles, UsuarioActual } from '../../../shared/auth/decoradores';
import type { UsuarioActualDto } from '../../../shared/auth/tipos';
import { CambiarRolService } from '../application/cambiar-rol.service';
import { PerfilService, type PerfilVista } from '../application/perfil.service';
import type { Sesion } from '../application/sesion.service';
import type { CambiosPerfil } from '../infrastructure/perfiles.repository';
import { ActualizarPerfilDto } from './dto/actualizar-perfil.dto';
import { CambiarRolDto } from './dto/cambiar-rol.dto';
import { PerfilDto } from './dto/perfil.dto';
import { SesionDto } from './dto/sesion.dto';

/** Siempre el perfil del usuario autenticado: ninguna ruta recibe un id (FR-034). */
@ApiTags('perfil')
@ApiBearerAuth()
@Controller('perfil')
export class PerfilController {
  constructor(
    private readonly perfiles: PerfilService,
    private readonly cambiarRolServicio: CambiarRolService,
  ) {}

  @Get()
  @Roles('postulante', 'estudiante')
  @ApiOkResponse({ type: PerfilDto })
  @ApiForbiddenResponse({
    description: 'sin_permiso (orientador y administrador no tienen perfil)',
  })
  obtener(@UsuarioActual() usuario: UsuarioActualDto): Promise<PerfilVista> {
    return this.perfiles.obtener(usuario);
  }

  /** Guardado por partes: solo cambian los campos enviados; `null` borra (FR-024). */
  @Patch()
  @Roles('postulante', 'estudiante')
  @ApiOkResponse({ type: PerfilDto })
  @ApiUnprocessableEntityResponse({ description: 'validacion (por campo en errors[])' })
  actualizar(
    @UsuarioActual() usuario: UsuarioActualDto,
    @Body() cambios: ActualizarPerfilDto,
  ): Promise<PerfilVista> {
    return this.perfiles.actualizar(usuario, cambios as CambiosPerfil);
  }

  /** "Ya ingresé, ahora soy estudiante" (FR-027): token nuevo con el rol actualizado. */
  @Post('rol')
  @Roles('postulante')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: SesionDto })
  @ApiUnprocessableEntityResponse({ description: 'transicion_rol_no_permitida · validacion' })
  cambiarRol(
    @UsuarioActual() usuario: UsuarioActualDto,
    @Body() datos: CambiarRolDto,
  ): Promise<Sesion> {
    return this.cambiarRolServicio.cambiar(usuario, datos);
  }
}
