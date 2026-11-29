import { createParamDecorator, type ExecutionContext, SetMetadata } from '@nestjs/common';
import type { PeticionAutenticada, Rol, ScopeToken, UsuarioActualDto } from './tipos';

export const CLAVE_PUBLICA = 'auth:publica';
export const CLAVE_ROLES = 'auth:roles';
export const CLAVE_PERMITIR_PENDIENTES = 'auth:permitir-pendientes';
export const CLAVE_PERMITIR_SCOPE = 'auth:permitir-scope';

/** Ruta sin autenticación. Toda ruta lleva `@Public()` o `@Roles(...)` (denegación por defecto). */
export const Public = (): MethodDecorator & ClassDecorator => SetMetadata(CLAVE_PUBLICA, true);

/** Roles que pueden usar la ruta. */
export const Roles = (...roles: Rol[]): MethodDecorator & ClassDecorator =>
  SetMetadata(CLAVE_ROLES, roles);

/** Permite la ruta aunque haya que cambiar la contraseña o aceptar documentos (R-14). */
export const PermitirPendientes = (): MethodDecorator & ClassDecorator =>
  SetMetadata(CLAVE_PERMITIR_PENDIENTES, true);

/** Permite la ruta a un token con un `scope` restringido (por ejemplo, `cancelar_eliminacion`). */
export const PermitirScope = (
  ...scopes: Exclude<ScopeToken, 'app'>[]
): MethodDecorator & ClassDecorator => SetMetadata(CLAVE_PERMITIR_SCOPE, scopes);

/** `{ sub, uid, rol, sid, scope }` del access token. Solo en rutas autenticadas. */
export const UsuarioActual = createParamDecorator(
  (_dato: unknown, ctx: ExecutionContext): UsuarioActualDto => {
    const req = ctx.switchToHttp().getRequest<PeticionAutenticada>();
    if (!req.user) {
      throw new Error('@UsuarioActual() se usó en una ruta sin autenticación.');
    }
    const { sub, uid, rol, sid, scope } = req.user;
    return { sub, uid, rol, sid, scope };
  },
);
