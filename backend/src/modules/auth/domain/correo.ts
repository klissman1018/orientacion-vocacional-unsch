/** Correos (FR-002): se guardan normalizados y se validan con un formato RFC 5322 simplificado. */
export const MAXIMO_CARACTERES_CORREO = 254;
const MAXIMO_PARTE_LOCAL = 64;

const PARTE_LOCAL = /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/;
const ETIQUETA_DOMINIO = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const DOMINIO_SUPERIOR = /^[a-z]{2,63}$/;

/** `trim` + minúsculas. */
export function normalizarCorreo(correo: string): string {
  return correo.trim().toLowerCase();
}

/** Valida un correo **ya normalizado**: formato y ≤ 254 caracteres. Función pura. */
export function esCorreoValido(correo: string): boolean {
  if (correo.length === 0 || correo.length > MAXIMO_CARACTERES_CORREO) return false;

  const arroba = correo.lastIndexOf('@');
  if (arroba <= 0 || arroba !== correo.indexOf('@')) return false;

  const local = correo.slice(0, arroba);
  const dominio = correo.slice(arroba + 1);
  if (local.length > MAXIMO_PARTE_LOCAL || !PARTE_LOCAL.test(local)) return false;

  const etiquetas = dominio.split('.');
  if (etiquetas.length < 2) return false;
  const superior = etiquetas[etiquetas.length - 1];
  return etiquetas.every((e) => ETIQUETA_DOMINIO.test(e)) && DOMINIO_SUPERIOR.test(superior);
}
