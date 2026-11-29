import { Injectable } from '@nestjs/common';
import { CodigoError } from '../../../shared/errores/codigos';
import { ProblemaException } from '../../../shared/errores/problema.exception';
import { completarContexto } from '../../../shared/tenant/contexto-peticion';
import { RefreshTokensRepository } from '../infrastructure/refresh-tokens.repository';
import { RevocacionStore } from '../infrastructure/revocacion.store';
import { UsuariosRepository } from '../infrastructure/usuarios.repository';
import { AuditoriaService } from './auditoria.service';
import { type SesionAbierta, SesionService } from './sesion.service';
import { TokensService } from './tokens.service';

const sesionInvalida = () => new ProblemaException(CodigoError.SesionInvalida);

/**
 * `POST /auth/refresh` (research R-03): rota el refresh token dentro de su familia y emite un
 * access token con los pendientes actuales. Si llega un token ya rotado, revoca la familia
 * entera, porque alguien más lo tiene.
 */
@Injectable()
export class RenovarSesionService {
  constructor(
    private readonly tokens: TokensService,
    private readonly refreshTokens: RefreshTokensRepository,
    private readonly revocacion: RevocacionStore,
    private readonly usuarios: UsuariosRepository,
    private readonly auditoria: AuditoriaService,
    private readonly sesiones: SesionService,
  ) {}

  async renovar(
    refreshToken: string | undefined,
    userAgent?: string | null,
  ): Promise<SesionAbierta> {
    if (!refreshToken) throw sesionInvalida();
    const actual = await this.refreshTokens.buscarPorHash(this.tokens.hashRefresh(refreshToken));
    if (!actual) throw sesionInvalida();

    if (actual.revocadoAt !== null) {
      if (actual.revocadoMotivo === 'rotacion') await this.reutilizacion(actual);
      throw sesionInvalida();
    }

    const ahora = new Date();
    if (actual.expiraAt <= ahora || actual.familiaExpiraAt <= ahora) {
      await this.revocarFamilia(actual.familiaId, 'logout');
      throw sesionInvalida();
    }

    const usuario = await this.usuarios.buscarPorId(actual.usuarioId);
    if (!usuario || usuario.estado !== 'activa') {
      await this.revocarFamilia(actual.familiaId, 'suspension');
      throw sesionInvalida();
    }

    const siguiente = this.tokens.generarRefresh();
    const rotacion = await this.refreshTokens.rotar({
      actual,
      tokenHash: siguiente.hash,
      expiraAt: this.tokens.expiracionRefresh(ahora),
      userAgent,
    });
    if (rotacion.resultado === 'reutilizado') {
      await this.reutilizacion(actual);
      throw sesionInvalida();
    }

    const sesion = await this.sesiones.emitir(usuario.id, actual.familiaId, 'app');
    return { sesion, refreshToken: siguiente.token, sid: actual.familiaId };
  }

  private async reutilizacion(token: { familiaId: string; usuarioId: string }): Promise<void> {
    await this.revocarFamilia(token.familiaId, 'reutilizacion');
    const usuario = await this.usuarios.buscarPorId(token.usuarioId);
    completarContexto({ usuarioId: token.usuarioId, universidadId: usuario?.universidadId });
    await this.auditoria.registrar('sesion_reutilizacion_detectada', {
      usuarioId: token.usuarioId,
      universidadId: usuario?.universidadId ?? null,
      cambios: { sid: token.familiaId },
    });
  }

  private async revocarFamilia(
    familiaId: string,
    motivo: 'logout' | 'reutilizacion' | 'suspension',
  ): Promise<void> {
    await this.refreshTokens.revocarFamilia(familiaId, motivo);
    await this.revocacion.revocarSesion(familiaId);
  }
}
