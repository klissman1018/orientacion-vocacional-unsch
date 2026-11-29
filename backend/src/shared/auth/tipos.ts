import type { Request } from 'express';

export type Rol = 'postulante' | 'estudiante' | 'orientador' | 'administrador';
export const TODOS_LOS_ROLES: readonly Rol[] = [
  'postulante',
  'estudiante',
  'orientador',
  'administrador',
];

/** `app`: sesión normal. `cancelar_eliminacion`: solo para cancelar una eliminación pendiente. */
export type ScopeToken = 'app' | 'cancelar_eliminacion';

/** Pendientes que bloquean el uso normal (EstadoCuentaGuard). */
export interface PendientesToken {
  /** Debe cambiar la contraseña. */
  dcp: boolean;
  /** Tiene documentos legales sin aceptar. */
  docs: boolean;
}

/** Claims del access token (research R-03). */
export interface ClaimsAcceso {
  sub: string;
  uid: string;
  rol: Rol;
  sid: string;
  scope: ScopeToken;
  pend: PendientesToken;
  iat: number;
  exp: number;
}

/** Lo que `@UsuarioActual()` entrega a los controladores. */
export interface UsuarioActualDto {
  sub: string;
  uid: string;
  rol: Rol;
  sid: string;
  scope: ScopeToken;
}

/** `req.id` (el requestId) lo declara pino-http sobre `Request`. */
export interface PeticionAutenticada extends Request {
  user?: ClaimsAcceso;
}
