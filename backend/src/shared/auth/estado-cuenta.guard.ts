import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { CodigoError } from '../errores/codigos';
import { ProblemaException } from '../errores/problema.exception';
import { CLAVE_PERMITIR_PENDIENTES, CLAVE_PUBLICA } from './decoradores';
import type { PeticionAutenticada } from './tipos';

/**
 * Bloquea el uso normal mientras haya que cambiar la contraseña o aceptar documentos legales
 * (claims `pend`), salvo en las rutas `@PermitirPendientes()` (research R-13 y R-14).
 */
@Injectable()
export class EstadoCuentaGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const destinos = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(CLAVE_PUBLICA, destinos)) return true;
    if (this.reflector.getAllAndOverride<boolean>(CLAVE_PERMITIR_PENDIENTES, destinos)) return true;

    const pend = context.switchToHttp().getRequest<PeticionAutenticada>().user?.pend;
    if (pend?.dcp) throw new ProblemaException(CodigoError.CambioPasswordRequerido);
    if (pend?.docs) throw new ProblemaException(CodigoError.ConsentimientoRequerido);
    return true;
  }
}
