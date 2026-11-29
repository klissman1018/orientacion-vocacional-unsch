import { type CanActivate, type ExecutionContext, Injectable, Logger } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { CodigoError } from '../errores/codigos';
import { ProblemaException } from '../errores/problema.exception';
import { CLAVE_PERMITIR_SCOPE, CLAVE_PUBLICA } from './decoradores';
import { RevocacionConsulta } from './revocacion-consulta';
import type { ClaimsAcceso, PeticionAutenticada, ScopeToken } from './tipos';

const SCOPES: readonly ScopeToken[] = ['app', 'cancelar_eliminacion'];

function extraerBearer(req: PeticionAutenticada): string | undefined {
  const cabecera = req.headers.authorization;
  if (typeof cabecera !== 'string') return undefined;
  const [esquema, token] = cabecera.split(' ');
  return esquema?.toLowerCase() === 'bearer' && token ? token : undefined;
}

function sonClaimsValidos(c: Partial<ClaimsAcceso>): c is ClaimsAcceso {
  return (
    typeof c.sub === 'string' &&
    typeof c.uid === 'string' &&
    typeof c.sid === 'string' &&
    typeof c.rol === 'string' &&
    typeof c.iat === 'number' &&
    SCOPES.includes(c.scope as ScopeToken) &&
    typeof c.pend === 'object' &&
    c.pend !== null
  );
}

/**
 * Guard global de autenticación (research R-03 y R-04). Las rutas `@Public()` pasan sin token.
 * Si Redis no responde, falla cerrado con 503.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  private readonly logger = new Logger(JwtAuthGuard.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly revocacion: RevocacionConsulta,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const destinos = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(CLAVE_PUBLICA, destinos)) return true;

    const req = context.switchToHttp().getRequest<PeticionAutenticada>();
    const token = extraerBearer(req);
    if (!token) throw new ProblemaException(CodigoError.SesionInvalida);

    let claims: Partial<ClaimsAcceso>;
    try {
      claims = await this.jwt.verifyAsync<ClaimsAcceso>(token, { algorithms: ['HS256'] });
    } catch (error) {
      if (error instanceof Error && error.name === 'TokenExpiredError') {
        throw new ProblemaException(CodigoError.TokenExpirado);
      }
      throw new ProblemaException(CodigoError.SesionInvalida);
    }
    if (!sonClaimsValidos(claims)) throw new ProblemaException(CodigoError.SesionInvalida);

    if (claims.scope !== 'app') {
      const permitidos = this.reflector.getAllAndOverride<ScopeToken[]>(
        CLAVE_PERMITIR_SCOPE,
        destinos,
      );
      if (!permitidos?.includes(claims.scope)) throw new ProblemaException(CodigoError.SinPermiso);
    }

    let revocado: boolean;
    try {
      revocado = await this.revocacion.estaRevocado(claims.sid, claims.sub, claims.iat);
    } catch (error) {
      this.logger.error(`No se pudo consultar la revocación en Redis: ${String(error)}`);
      throw new ProblemaException(CodigoError.ServicioNoDisponible, { retryAfter: 5 });
    }
    if (revocado) throw new ProblemaException(CodigoError.SesionInvalida);

    req.user = claims;
    return true;
  }
}
