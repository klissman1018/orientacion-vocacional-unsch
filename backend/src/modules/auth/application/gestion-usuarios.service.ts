import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import bcrypt from 'bcrypt';
import type { UsuarioActualDto } from '../../../shared/auth/tipos';
import { Configuracion } from '../../../shared/config/configuracion';
import { CodigoError } from '../../../shared/errores/codigos';
import { ProblemaException } from '../../../shared/errores/problema.exception';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { type AccionCuenta, type EstadoCuenta, transicionar } from '../domain/cuenta';
import { normalizarCorreo } from '../domain/correo';
import { motivoParaNoSuspender } from '../domain/politica-administradores';
import { RefreshTokensRepository } from '../infrastructure/refresh-tokens.repository';
import { RevocacionStore } from '../infrastructure/revocacion.store';
import {
  type FiltrosListado,
  type UsuarioConPerfil,
  type UsuarioListado,
  UsuariosRepository,
} from '../infrastructure/usuarios.repository';
import { AuditoriaService } from './auditoria.service';

export type RolPersonal = 'orientador' | 'administrador';

export interface DatosNuevoPersonal {
  rol: RolPersonal;
  email: string;
  nombres: string;
  apellidos: string;
  passwordTemporal: string;
}

export interface PaginaUsuarios {
  items: UsuarioListado[];
  pagina: number;
  tamano: number;
  total: number;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const CODIGO_POR_MOTIVO = {
  no_puede_suspenderse_a_si_mismo: CodigoError.NoPuedeSuspenderseASiMismo,
  ultimo_administrador: CodigoError.UltimoAdministrador,
} as const;

const aListado = (u: UsuarioConPerfil): UsuarioListado => ({
  id: u.id,
  email: u.email ?? '',
  nombres: u.perfil?.nombres ?? null,
  apellidos: u.perfil?.apellidos ?? null,
  rol: u.rol,
  estado: u.estado,
  createdAt: u.createdAt,
  ultimoAcceso: u.ultimoAcceso,
});

/**
 * Gestión de usuarios del administrador (US5, FR-019, FR-028, FR-029). Todo se limita a la
 * universidad del administrador: un id de otra universidad responde 404. La auditoría guarda al
 * administrador como actor y al afectado en `entidad_id`, nunca su correo ni su nombre.
 */
@Injectable()
export class GestionUsuariosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: Configuracion,
    private readonly usuarios: UsuariosRepository,
    private readonly refreshTokens: RefreshTokensRepository,
    private readonly revocacion: RevocacionStore,
    private readonly auditoria: AuditoriaService,
  ) {}

  async listar(
    actor: UsuarioActualDto,
    filtros: FiltrosListado,
    pagina: number,
    tamano: number,
  ): Promise<PaginaUsuarios> {
    const { items, total } = await this.usuarios.listarParaAdmin(
      actor.uid,
      filtros,
      pagina,
      tamano,
    );
    return { items, pagina, tamano, total };
  }

  /** Orientador o administrador, sin año de nacimiento y con `debe_cambiar_password`. */
  async crearPersonal(actor: UsuarioActualDto, datos: DatosNuevoPersonal): Promise<UsuarioListado> {
    const email = normalizarCorreo(datos.email);
    if (await this.usuarios.buscarPorEmail(email)) {
      throw new ProblemaException(CodigoError.CorreoRegistrado);
    }
    const passwordHash = await bcrypt.hash(datos.passwordTemporal, this.config.BCRYPT_COST);

    // Si otro administrador crea el mismo correo a la vez, el UNIQUE responde 409 (P2002).
    const creado = await this.prisma.$transaction(async (tx) => {
      const usuario = await this.usuarios.crearConPerfil(tx, {
        universidadId: actor.uid,
        email,
        passwordHash,
        rol: datos.rol,
        anioNacimiento: null,
        debeCambiarPassword: true,
        nombres: datos.nombres,
        apellidos: datos.apellidos,
      });
      await this.registrar('usuario_creado_por_admin', actor, usuario.id, { rol: datos.rol }, tx);
      return usuario;
    });
    return aListado(creado);
  }

  /** Suspende y revoca todas sus sesiones al instante (R-04). */
  async suspender(actor: UsuarioActualDto, id: string): Promise<UsuarioListado> {
    let familias: string[] = [];
    const resultado = await this.prisma.$transaction(async (tx) => {
      // Primero el bloqueo: dos suspensiones a la vez no pueden dejar cero administradores.
      const activos = await this.usuarios.bloquearAdministradoresActivos(tx, actor.uid);
      const objetivo = await this.objetivo(actor, id, tx);
      const motivo = motivoParaNoSuspender({
        actorId: actor.sub,
        objetivo,
        administradoresActivos: activos.length,
      });
      if (motivo) throw new ProblemaException(CODIGO_POR_MOTIVO[motivo]);

      const estado = this.siguienteEstado(objetivo.estado, 'suspender');
      await this.usuarios.actualizarEstado(tx, objetivo.id, estado);
      familias = await this.refreshTokens.revocarTodasDelUsuario(
        objetivo.id,
        'suspension',
        undefined,
        tx,
      );
      await this.registrar('cuenta_suspendida', actor, objetivo.id, { rol: objetivo.rol }, tx);
      return { ...aListado(objetivo), estado };
    });
    await this.revocarAccesos(id, familias);
    return resultado;
  }

  async reactivar(actor: UsuarioActualDto, id: string): Promise<UsuarioListado> {
    return this.prisma.$transaction(async (tx) => {
      const objetivo = await this.objetivo(actor, id, tx);
      const estado = this.siguienteEstado(objetivo.estado, 'reactivar');
      await this.usuarios.actualizarEstado(tx, objetivo.id, estado);
      await this.registrar('cuenta_reactivada', actor, objetivo.id, { rol: objetivo.rol }, tx);
      return { ...aListado(objetivo), estado };
    });
  }

  /** Para quien olvidó su contraseña: revoca sus sesiones y le obliga a cambiarla (R-14). */
  async asignarPasswordTemporal(
    actor: UsuarioActualDto,
    id: string,
    passwordTemporal: string,
  ): Promise<void> {
    if (id === actor.sub) {
      throw new ProblemaException(CodigoError.Conflicto, {
        detail: 'Para cambiar tu propia contraseña usa "Mi cuenta".',
      });
    }
    const passwordHash = await bcrypt.hash(passwordTemporal, this.config.BCRYPT_COST);
    const familias = await this.prisma.$transaction(async (tx) => {
      const objetivo = await this.objetivo(actor, id, tx);
      await this.usuarios.asignarPasswordTemporal(tx, objetivo.id, passwordHash);
      const revocadas = await this.refreshTokens.revocarTodasDelUsuario(
        objetivo.id,
        'cambio_password',
        undefined,
        tx,
      );
      await this.registrar('password_temporal_asignada', actor, objetivo.id, {}, tx);
      return revocadas;
    });
    await this.revocarAccesos(id, familias);
  }

  /** El usuario afectado, solo si es de la universidad del administrador y no está anonimizado. */
  private async objetivo(
    actor: UsuarioActualDto,
    id: string,
    tx: Prisma.TransactionClient,
  ): Promise<UsuarioConPerfil> {
    const usuario = UUID.test(id)
      ? await this.usuarios.buscarEnUniversidad(id, actor.uid, tx)
      : null;
    if (!usuario || usuario.estado === 'anonimizada') {
      throw new ProblemaException(CodigoError.NoEncontrado);
    }
    return usuario;
  }

  private siguienteEstado(estado: EstadoCuenta, accion: AccionCuenta): EstadoCuenta {
    const siguiente = transicionar(estado, accion);
    if (!siguiente) throw new ProblemaException(CodigoError.TransicionEstadoInvalida);
    return siguiente;
  }

  /** Los access tokens vigentes dejan de servir: por sesión (`ses:rev`) y por usuario (`usr:rev`). */
  private async revocarAccesos(usuarioId: string, familias: string[]): Promise<void> {
    await this.revocacion.revocarSesiones(familias);
    await this.revocacion.revocarUsuarioDesde(usuarioId);
  }

  private registrar(
    accion: Parameters<AuditoriaService['registrar']>[0],
    actor: UsuarioActualDto,
    afectadoId: string,
    cambios: Prisma.InputJsonObject,
    tx: Prisma.TransactionClient,
  ): Promise<void> {
    return this.auditoria.registrar(
      accion,
      {
        usuarioId: actor.sub,
        universidadId: actor.uid,
        entidad: 'usuario',
        entidadId: afectadoId,
        cambios,
      },
      tx,
    );
  }
}
