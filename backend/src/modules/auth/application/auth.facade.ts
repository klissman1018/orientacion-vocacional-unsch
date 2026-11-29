import { Injectable } from '@nestjs/common';
import type { UsuarioActualDto } from '../../../shared/auth/tipos';
import type { FiltrosListado, UsuarioListado } from '../infrastructure/usuarios.repository';
import {
  type DatosNuevoPersonal,
  GestionUsuariosService,
  type PaginaUsuarios,
} from './gestion-usuarios.service';

/**
 * Lo único del módulo auth que puede usar el módulo `administracion` (principio I): delega en
 * `GestionUsuariosService`, que aplica las reglas de dominio y el aislamiento por universidad.
 */
@Injectable()
export class AuthFacade {
  constructor(private readonly gestion: GestionUsuariosService) {}

  listarUsuarios(
    actor: UsuarioActualDto,
    filtros: FiltrosListado,
    pagina: number,
    tamano: number,
  ): Promise<PaginaUsuarios> {
    return this.gestion.listar(actor, filtros, pagina, tamano);
  }

  crearPersonal(actor: UsuarioActualDto, datos: DatosNuevoPersonal): Promise<UsuarioListado> {
    return this.gestion.crearPersonal(actor, datos);
  }

  suspender(actor: UsuarioActualDto, id: string): Promise<UsuarioListado> {
    return this.gestion.suspender(actor, id);
  }

  reactivar(actor: UsuarioActualDto, id: string): Promise<UsuarioListado> {
    return this.gestion.reactivar(actor, id);
  }

  asignarPasswordTemporal(actor: UsuarioActualDto, id: string, password: string): Promise<void> {
    return this.gestion.asignarPasswordTemporal(actor, id, password);
  }
}
