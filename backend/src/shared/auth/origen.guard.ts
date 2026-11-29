import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { Configuracion } from '../config/configuracion';
import { CodigoError } from '../errores/codigos';
import { ProblemaException } from '../errores/problema.exception';

/**
 * Protección CSRF de las rutas que usan la cookie `rt` (research R-05): además de
 * `SameSite=Strict`, la cabecera `Origin` debe estar en `CORS_ORIGINS`. Sin `Origin` se niega.
 */
@Injectable()
export class OrigenGuard implements CanActivate {
  constructor(private readonly config: Configuracion) {}

  canActivate(context: ExecutionContext): boolean {
    const origen = context.switchToHttp().getRequest<Request>().headers.origin;
    if (typeof origen !== 'string' || !this.config.CORS_ORIGINS.includes(origen)) {
      throw new ProblemaException(CodigoError.SinPermiso, {
        detail: 'El origen de la petición no está permitido.',
      });
    }
    return true;
  }
}
