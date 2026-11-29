/** Reglas de contraseña (FR-003): ≥ 8 caracteres, ≤ 72 bytes (límite de bcrypt), letra y número. */
export type ReglaContrasena = 'minimo' | 'maximoBytes' | 'letra' | 'numero';

export const MINIMO_CARACTERES = 8;
export const MAXIMO_BYTES = 72;

const LETRA = /\p{L}/u;
const NUMERO = /\p{N}/u;

/** Devuelve las reglas incumplidas (vacío si la contraseña es válida). Función pura. */
export function validarContrasena(contrasena: string): ReglaContrasena[] {
  const incumplidas: ReglaContrasena[] = [];
  // Se cuentan puntos de código, no unidades UTF-16, para que un emoji cuente como un carácter.
  if ([...contrasena].length < MINIMO_CARACTERES) incumplidas.push('minimo');
  if (new TextEncoder().encode(contrasena).length > MAXIMO_BYTES) incumplidas.push('maximoBytes');
  if (!LETRA.test(contrasena)) incumplidas.push('letra');
  if (!NUMERO.test(contrasena)) incumplidas.push('numero');
  return incumplidas;
}

export function esContrasenaValida(contrasena: string): boolean {
  return validarContrasena(contrasena).length === 0;
}
