import { Injectable } from '@nestjs/common';
import { type Rol, TODOS_LOS_ROLES, type UsuarioActualDto } from '../../../shared/auth/tipos';
import { CodigoError } from '../../../shared/errores/codigos';
import { ProblemaException } from '../../../shared/errores/problema.exception';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { puedeTransicionar } from '../domain/politica-roles';
import type { CambiosPerfil } from '../infrastructure/perfiles.repository';
import { PerfilesRepository } from '../infrastructure/perfiles.repository';
import { RevocacionStore } from '../infrastructure/revocacion.store';
import { UsuariosRepository } from '../infrastructure/usuarios.repository';
import { AuditoriaService } from './auditoria.service';
import { PerfilService } from './perfil.service';
import { type Sesion, SesionService } from './sesion.service';

export interface DatosCambioRol {
  rol: string;
  carreraId?: string;
  ciclo?: number;
}

const esRol = (valor: string): valor is Rol =>
  (TODOS_LOS_ROLES as readonly string[]).includes(valor);

/**
 * "Ya ingresé, ahora soy estudiante" (FR-027), sin aprobación. Revoca los access tokens
 * anteriores (llevan el rol viejo) y emite uno nuevo para la misma familia de sesión.
 */
@Injectable()
export class CambiarRolService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly usuarios: UsuariosRepository,
    private readonly perfiles: PerfilesRepository,
    private readonly perfil: PerfilService,
    private readonly revocacion: RevocacionStore,
    private readonly auditoria: AuditoriaService,
    private readonly sesiones: SesionService,
  ) {}

  async cambiar(actor: UsuarioActualDto, datos: DatosCambioRol): Promise<Sesion> {
    const usuario = await this.usuarios.buscarPorId(actor.sub);
    if (!usuario) throw new ProblemaException(CodigoError.SesionInvalida);
    if (!esRol(datos.rol) || !puedeTransicionar(usuario.rol, datos.rol)) {
      throw new ProblemaException(CodigoError.TransicionRolNoPermitida);
    }
    const hacia = datos.rol;

    const cambios: CambiosPerfil = {
      ...(datos.carreraId !== undefined ? { carreraId: datos.carreraId } : {}),
      ...(datos.ciclo !== undefined ? { ciclo: datos.ciclo } : {}),
    };
    // Con las reglas del rol nuevo: la carrera debe ser activa y de su universidad.
    await this.perfil.validar('estudiante', usuario.universidadId, cambios);

    await this.prisma.$transaction(async (tx) => {
      await this.usuarios.cambiarRol(tx, usuario.id, hacia);
      // El colegio de procedencia se conserva (data-model).
      if (Object.keys(cambios).length > 0) {
        await this.perfiles.actualizarParcial(usuario.id, cambios, tx);
      }
      await this.auditoria.registrar(
        'cambio_rol',
        {
          usuarioId: usuario.id,
          universidadId: usuario.universidadId,
          entidad: 'usuario',
          entidadId: usuario.id,
          cambios: { desde: usuario.rol, hacia },
        },
        tx,
      );
    });

    // Los tokens emitidos antes de este segundo llevan el rol viejo: dejan de servir al instante.
    await this.revocacion.revocarUsuarioDesde(usuario.id);
    return this.sesiones.emitir(usuario.id, actor.sid, 'app');
  }
}
