import { Injectable } from '@nestjs/common';
import { Configuracion } from '../../../shared/config/configuracion';
import { RevocacionConsulta } from '../../../shared/auth/revocacion-consulta';
import { RedisService } from '../../../shared/redis/redis.service';

export const claveSesionRevocada = (sid: string): string => `ses:rev:${sid}`;
export const claveUsuarioRevocado = (usuarioId: string): string => `usr:rev:${usuarioId}`;

/**
 * Revocación inmediata de access tokens en Redis (research R-04). Las claves duran lo mismo que
 * un access token: pasado ese tiempo, cualquier token afectado ya venció por sí solo.
 */
@Injectable()
export class RevocacionStore extends RevocacionConsulta {
  constructor(
    private readonly redis: RedisService,
    private readonly config: Configuracion,
  ) {
    super();
  }

  /** Invalida todos los access tokens de una sesión (logout, familia revocada). */
  async revocarSesion(sid: string): Promise<void> {
    await this.redis.cliente.set(claveSesionRevocada(sid), '1', 'EX', this.config.JWT_ACCESS_TTL);
  }

  async revocarSesiones(sids: readonly string[]): Promise<void> {
    if (sids.length === 0) return;
    const pipeline = this.redis.cliente.pipeline();
    for (const sid of sids) {
      pipeline.set(claveSesionRevocada(sid), '1', 'EX', this.config.JWT_ACCESS_TTL);
    }
    await pipeline.exec();
  }

  /**
   * Invalida los access tokens del usuario emitidos **antes** de `epoch` (segundos). Un token
   * emitido en el mismo segundo sigue siendo válido, para no rechazar el que se entrega justo
   * después de un cambio de rol.
   */
  async revocarUsuarioDesde(
    usuarioId: string,
    epoch = Math.floor(Date.now() / 1000),
  ): Promise<void> {
    await this.redis.cliente.set(
      claveUsuarioRevocado(usuarioId),
      String(epoch),
      'EX',
      this.config.JWT_ACCESS_TTL,
    );
  }

  /** Un solo `MGET` por petición autenticada. Si Redis falla, lanza (el guard responde 503). */
  async estaRevocado(sid: string, usuarioId: string, iat: number): Promise<boolean> {
    const [sesion, usuario] = await this.redis.cliente.mget(
      claveSesionRevocada(sid),
      claveUsuarioRevocado(usuarioId),
    );
    if (sesion !== null) return true;
    return usuario !== null && iat < Number(usuario);
  }
}
