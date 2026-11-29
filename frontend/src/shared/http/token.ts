/**
 * Access token **solo en memoria** (research R-17): nunca en localStorage, sessionStorage ni
 * cookies legibles por JavaScript. Si se recarga la página, la sesión se recupera con la
 * cookie HttpOnly del refresh (`POST /auth/refresh`).
 */
let tokenActual: string | null = null;

export function obtener(): string | null {
  return tokenActual;
}

export function guardar(token: string): void {
  tokenActual = token;
}

export function limpiar(): void {
  tokenActual = null;
}
