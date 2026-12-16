/** Separadores habituales en la parte local de un correo (juan.perez, maria_lopez, ana-luz). */
const SEPARADORES = /[._\-+]+/;

function capitalizar(palabra: string): string {
  const minusculas = palabra.toLocaleLowerCase('es-PE');
  return minusculas.charAt(0).toLocaleUpperCase('es-PE') + minusculas.slice(1);
}

/**
 * Nombre para el saludo de `/inicio`: el primer nombre del perfil si existe; si no, uno derivado
 * del correo: de las palabras antes de la @ (solo sus letras), la primera con 2 letras o más,
 * capitalizada. Devuelve `null` si ninguna tiene 2 letras, para saludar solo con "¡Hola!".
 */
export function nombreParaSaludo(nombres: string | null | undefined, email: string): string | null {
  const primerNombre = nombres?.trim().split(/\s+/)[0];
  if (primerNombre) return primerNombre;

  const local = email.split('@')[0] ?? '';
  const palabra = local
    .split(SEPARADORES)
    .map((parte) => parte.replace(/\P{L}+/gu, ''))
    .find((letras) => letras.length >= 2);
  return palabra ? capitalizar(palabra) : null;
}
