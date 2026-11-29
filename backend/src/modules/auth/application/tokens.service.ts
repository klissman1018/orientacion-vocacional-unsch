import { createHash, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Configuracion } from '../../../shared/config/configuracion';
import type { ClaimsAcceso, Rol, ScopeToken } from '../../../shared/auth/tipos';

export interface DatosAcceso {
  usuarioId: string;
  universidadId: string;
  rol: Rol;
  /** Id de la familia de refresh tokens (= sesión). */
  sid: string;
  scope: ScopeToken;
  debeCambiarPassword: boolean;
  documentosPendientes: number;
}

export interface TokenAcceso {
  accessToken: string;
  /** Segundos de vigencia (`expiraEn` de SesionDto). */
  expiraEn: number;
}

export interface TokenRefresh {
  /** Valor opaco que va en la cookie `rt`; nunca se guarda. */
  token: string;
  /** SHA-256 en hexadecimal, lo único que se guarda (`refresh_tokens.token_hash`). */
  hash: string;
}

const BYTES_REFRESH = 32;
const DIA_MS = 24 * 60 * 60 * 1000;

/** Emisión de tokens de sesión (research R-03). */
@Injectable()
export class TokensService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: Configuracion,
  ) {}

  /** Access token JWT HS256 con `sub`, `uid`, `rol`, `sid`, `scope` y `pend`. */
  async firmarAcceso(datos: DatosAcceso): Promise<TokenAcceso> {
    const claims: Omit<ClaimsAcceso, 'iat' | 'exp'> = {
      sub: datos.usuarioId,
      uid: datos.universidadId,
      rol: datos.rol,
      sid: datos.sid,
      scope: datos.scope,
      pend: { dcp: datos.debeCambiarPassword, docs: datos.documentosPendientes > 0 },
    };
    const accessToken = await this.jwt.signAsync(claims, {
      algorithm: 'HS256',
      expiresIn: this.config.JWT_ACCESS_TTL,
    });
    return { accessToken, expiraEn: this.config.JWT_ACCESS_TTL };
  }

  /** Refresh token opaco de 32 bytes (base64url) y su hash. */
  generarRefresh(): TokenRefresh {
    const token = randomBytes(BYTES_REFRESH).toString('base64url');
    return { token, hash: this.hashRefresh(token) };
  }

  hashRefresh(token: string): string {
    return createHash('sha256').update(token, 'utf8').digest('hex');
  }

  /** Vencimiento de un refresh token emitido ahora (7 días por defecto). */
  expiracionRefresh(ahora = new Date()): Date {
    return new Date(ahora.getTime() + this.config.REFRESH_TTL_DIAS * DIA_MS);
  }

  /** Vencimiento máximo de una familia creada ahora (30 días por defecto). */
  expiracionFamilia(ahora = new Date()): Date {
    return new Date(ahora.getTime() + this.config.REFRESH_FAMILIA_MAX_DIAS * DIA_MS);
  }
}
