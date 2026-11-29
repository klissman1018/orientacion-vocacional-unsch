import { Injectable } from '@nestjs/common';
import type { UsuarioActualDto } from '../../../shared/auth/tipos';
import { RefreshTokensRepository } from '../infrastructure/refresh-tokens.repository';
import { RevocacionStore } from '../infrastructure/revocacion.store';
import { AuditoriaService } from './auditoria.service';

/** `POST /auth/logout` (FR-014): la sesión no puede volver a usarse. Es idempotente. */
@Injectable()
export class CerrarSesionService {
  constructor(
    private readonly refreshTokens: RefreshTokensRepository,
    private readonly revocacion: RevocacionStore,
    private readonly auditoria: AuditoriaService,
  ) {}

  async cerrar(usuario: UsuarioActualDto): Promise<void> {
    // Primero Redis: el access token deja de servir aunque falle la BD.
    await this.revocacion.revocarSesion(usuario.sid);
    const revocados = await this.refreshTokens.revocarFamilia(usuario.sid, 'logout');
    if (revocados > 0) {
      await this.auditoria.registrar('logout', {
        usuarioId: usuario.sub,
        universidadId: usuario.uid,
        cambios: { sid: usuario.sid },
      });
    }
  }
}
