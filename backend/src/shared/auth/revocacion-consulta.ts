/**
 * Puerto que consulta `JwtAuthGuard` para saber si una sesión o un usuario fueron revocados.
 * Lo implementa `RevocacionStore` del módulo auth (Redis); así `shared/` no depende de un módulo.
 */
export abstract class RevocacionConsulta {
  /** `true` si el `sid` está revocado o si el token se emitió antes de revocar al usuario. */
  abstract estaRevocado(sid: string, usuarioId: string, iat: number): Promise<boolean>;
}
