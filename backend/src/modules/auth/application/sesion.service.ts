import { Injectable } from '@nestjs/common';
import type { Rol } from '@prisma/client';
import { v7 as uuidv7 } from 'uuid';
import type { ScopeToken } from '../../../shared/auth/tipos';
import { CodigoError } from '../../../shared/errores/codigos';
import { ProblemaException } from '../../../shared/errores/problema.exception';
import { calcularAvance, type PreferenciasParaAvance } from '../domain/avance-perfil';
import {
  type DocumentoPendiente,
  documentosPendientes,
  requiereDeclaracionTutor,
} from '../domain/consentimientos';
import { anioActualLima } from '../domain/politica-edad';
import { ConsentimientosRepository } from '../infrastructure/consentimientos.repository';
import { RefreshTokensRepository } from '../infrastructure/refresh-tokens.repository';
import { type UsuarioConPerfil, UsuariosRepository } from '../infrastructure/usuarios.repository';
import { DocumentosLegalesService } from './documentos-legales.service';
import { TokensService } from './tokens.service';

/** `UsuarioSesionDto` de contracts/api-v1.md. */
export interface UsuarioSesion {
  id: string;
  email: string;
  rol: Rol;
  universidad: { id: string; slug: string; nombre: string };
  nombres: string | null;
  debeCambiarPassword: boolean;
  documentosPendientes: DocumentoPendiente[];
  /** Al aceptar los pendientes debe declarar la autorización de su tutor (FR-012 de F05b). */
  requiereTutor: boolean;
  perfil: { porcentaje: number; faltantes: string[] } | null;
  eliminacion: { fechaAnonimizacion: string } | null;
}

/** `SesionDto` de contracts/api-v1.md. */
export interface Sesion {
  accessToken: string;
  expiraEn: number;
  usuario: UsuarioSesion;
}

export interface SesionAbierta {
  sesion: Sesion;
  /** Valor de la cookie `rt` (solo se envía en `Set-Cookie`, nunca en el cuerpo). */
  refreshToken: string;
  /** Id de la familia de refresh tokens (= `sid` del access token). */
  sid: string;
}

function comoPreferencias(valor: unknown): PreferenciasParaAvance | null {
  return valor !== null && typeof valor === 'object' ? (valor as PreferenciasParaAvance) : null;
}

/** Sesión sin refresh token (token restringido para cancelar la eliminación). */
export interface SesionRestringida {
  sesion: Sesion;
  refreshToken: null;
  sid: string;
}

/** Construye las sesiones: familia de refresh tokens, access token y datos del usuario (R-03). */
@Injectable()
export class SesionService {
  constructor(
    private readonly usuarios: UsuariosRepository,
    private readonly consentimientos: ConsentimientosRepository,
    private readonly documentos: DocumentosLegalesService,
    private readonly tokens: TokensService,
    private readonly refreshTokens: RefreshTokensRepository,
  ) {}

  /** Inicia una sesión nueva: crea la familia de refresh tokens y emite el access token. */
  async abrirSesion(usuarioId: string, userAgent?: string | null): Promise<SesionAbierta> {
    const refresh = this.tokens.generarRefresh();
    const ahora = new Date();
    const familia = await this.refreshTokens.crearFamilia({
      usuarioId,
      tokenHash: refresh.hash,
      expiraAt: this.tokens.expiracionRefresh(ahora),
      familiaExpiraAt: this.tokens.expiracionFamilia(ahora),
      userAgent,
    });
    const sesion = await this.emitir(usuarioId, familia.familiaId, 'app');
    return { sesion, refreshToken: refresh.token, sid: familia.familiaId };
  }

  /**
   * Sesión restringida de una cuenta `pendiente_eliminacion` (FR-031a): un access token con
   * `scope = cancelar_eliminacion` y un `sid` propio, **sin** familia de refresh tokens ni cookie.
   * Solo sirve para ver la sesión, cancelar la eliminación y salir.
   */
  async abrirSesionRestringida(usuarioId: string): Promise<SesionRestringida> {
    const sid = uuidv7();
    const sesion = await this.emitir(usuarioId, sid, 'cancelar_eliminacion');
    return { sesion, refreshToken: null, sid };
  }

  /**
   * Emite un access token para una sesión existente (`sid`) con los pendientes actuales leídos
   * de la BD, junto con los datos del usuario.
   */
  async emitir(usuarioId: string, sid: string, scope: ScopeToken): Promise<Sesion> {
    const usuario = await this.construirUsuarioSesion(usuarioId);
    const { accessToken, expiraEn } = await this.tokens.firmarAcceso({
      usuarioId: usuario.id,
      universidadId: usuario.universidad.id,
      rol: usuario.rol,
      sid,
      scope,
      debeCambiarPassword: usuario.debeCambiarPassword,
      documentosPendientes: usuario.documentosPendientes.length,
    });
    return { accessToken, expiraEn, usuario };
  }

  /** `UsuarioSesionDto` con los documentos pendientes y el avance real del perfil. */
  async construirUsuarioSesion(usuarioId: string): Promise<UsuarioSesion> {
    const usuario = await this.usuarios.buscarPorId(usuarioId);
    if (!usuario || !usuario.email || usuario.estado === 'anonimizada') {
      throw new ProblemaException(CodigoError.SesionInvalida);
    }
    const [vigentes, aceptadas] = await Promise.all([
      this.documentos.versionesVigentes(usuario.universidadId),
      this.consentimientos.ultimasAceptadas(usuario.id),
    ]);
    return this.aUsuarioSesion(usuario as UsuarioConPerfil & { email: string }, {
      documentosPendientes: documentosPendientes(vigentes, aceptadas),
    });
  }

  private aUsuarioSesion(
    usuario: UsuarioConPerfil & { email: string },
    extra: { documentosPendientes: DocumentoPendiente[] },
  ): UsuarioSesion {
    const perfil = usuario.perfil;
    const avance = calcularAvance(usuario.rol, {
      nombres: perfil?.nombres,
      apellidos: perfil?.apellidos,
      colegioProcedencia: perfil?.colegioProcedencia,
      carreraId: perfil?.carreraId,
      ciclo: perfil?.ciclo,
      preferencias: comoPreferencias(perfil?.preferencias),
    });
    const pendienteEliminacion =
      usuario.estado === 'pendiente_eliminacion' && usuario.anonimizarDesde !== null;

    return {
      id: usuario.id,
      email: usuario.email,
      rol: usuario.rol,
      universidad: usuario.universidad,
      nombres: perfil?.nombres ?? null,
      debeCambiarPassword: usuario.debeCambiarPassword,
      documentosPendientes: extra.documentosPendientes,
      requiereTutor: requiereDeclaracionTutor(
        extra.documentosPendientes,
        perfil?.anioNacimiento,
        anioActualLima(),
      ),
      perfil: avance,
      eliminacion: pendienteEliminacion
        ? { fechaAnonimizacion: usuario.anonimizarDesde!.toISOString() }
        : null,
    };
  }
}
