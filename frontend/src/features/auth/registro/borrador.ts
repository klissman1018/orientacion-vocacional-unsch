/**
 * Borrador del registro en `sessionStorage` (research R-17): si la red falla o se recarga la
 * página, no se pierde lo escrito. **Nunca** guarda la contraseña. Se borra al terminar o si la
 * persona resulta menor de 14 (no se guarda ningún dato suyo).
 */
export type RolRegistro = 'postulante' | 'estudiante';

export interface BorradorRegistro {
  rol?: RolRegistro;
  email?: string;
  /** Tal como se escribe (puede estar incompleto). */
  anioNacimiento?: string;
  declaracionTutor?: boolean;
  emailTutor?: string;
}

export const CLAVE_BORRADOR = 'ruta-wari:registro';

const esTexto = (v: unknown): v is string => typeof v === 'string';

/** Lee el borrador; ignora valores corruptos o claves desconocidas. */
export function leerBorrador(): BorradorRegistro {
  try {
    const crudo = sessionStorage.getItem(CLAVE_BORRADOR);
    if (!crudo) return {};
    const datos = JSON.parse(crudo) as Record<string, unknown>;
    const borrador: BorradorRegistro = {};
    if (datos.rol === 'postulante' || datos.rol === 'estudiante') borrador.rol = datos.rol;
    if (esTexto(datos.email)) borrador.email = datos.email;
    if (esTexto(datos.anioNacimiento)) borrador.anioNacimiento = datos.anioNacimiento;
    if (typeof datos.declaracionTutor === 'boolean')
      borrador.declaracionTutor = datos.declaracionTutor;
    if (esTexto(datos.emailTutor)) borrador.emailTutor = datos.emailTutor;
    return borrador;
  } catch {
    return {};
  }
}

export function guardarBorrador(borrador: BorradorRegistro): void {
  // Copia explícita de los campos permitidos: así nunca se cuela la contraseña.
  const { rol, email, anioNacimiento, declaracionTutor, emailTutor } = borrador;
  try {
    sessionStorage.setItem(
      CLAVE_BORRADOR,
      JSON.stringify({ rol, email, anioNacimiento, declaracionTutor, emailTutor }),
    );
  } catch {
    // Sin almacenamiento (modo privado estricto): el registro sigue funcionando en memoria.
  }
}

export function borrarBorrador(): void {
  try {
    sessionStorage.removeItem(CLAVE_BORRADOR);
  } catch {
    // Nada que borrar.
  }
}
