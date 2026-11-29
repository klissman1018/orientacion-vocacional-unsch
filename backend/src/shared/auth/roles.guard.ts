import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { CodigoError } from '../errores/codigos';
import { ProblemaException } from '../errores/problema.exception';
import { CLAVE_PUBLICA, CLAVE_ROLES } from './decoradores';
import type { PeticionAutenticada, Rol } from './tipos';

/** 403 `sin_permiso` si el rol no está en `@Roles`. Sin `@Roles`, se niega (por defecto). */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const destinos = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(CLAVE_PUBLICA, destinos)) return true;

    const roles = this.reflector.getAllAndOverride<Rol[]>(CLAVE_ROLES, destinos);
    const rol = context.switchToHttp().getRequest<PeticionAutenticada>().user?.rol;
    if (!roles?.length || !rol || !roles.includes(rol)) {
      throw new ProblemaException(CodigoError.SinPermiso);
    }
    return true;
  }
}
