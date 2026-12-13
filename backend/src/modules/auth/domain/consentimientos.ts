import { type EvaluacionEdad, evaluarEdad } from './politica-edad';

export type TipoDocumento = 'terminos' | 'privacidad';
export type TipoConsentimientoDominio = TipoDocumento | 'tutor';

export interface VersionDocumento {
  tipo: TipoDocumento;
  version: number;
}

/**
 * Documento por aceptar. `versionAceptada` es la última versión que la persona aceptó (`null` si
 * nunca aceptó ninguna): la pantalla distingue una bienvenida de una actualización.
 */
export interface DocumentoPendiente extends VersionDocumento {
  versionAceptada: number | null;
}

/** Última versión aceptada de cada documento (ausente = nunca aceptado). */
export type VersionesAceptadas = Partial<Record<TipoDocumento, number>>;

export interface ConsentimientoNuevo {
  tipo: TipoConsentimientoDominio;
  /** Versión del documento aceptado; en `tutor`, la de la política de privacidad vigente. */
  version: number;
  emailTutor: string | null;
}

/**
 * Documentos que la persona debe aceptar (FR-009): los vigentes cuya versión es mayor que la
 * última que aceptó. Conserva el orden de `vigentes`.
 */
export function documentosPendientes(
  vigentes: readonly VersionDocumento[],
  aceptadas: VersionesAceptadas,
): DocumentoPendiente[] {
  return vigentes
    .filter(({ tipo, version }) => (aceptadas[tipo] ?? 0) < version)
    .map(({ tipo, version }) => ({ tipo, version, versionAceptada: aceptadas[tipo] ?? null }));
}

/**
 * Consentimientos que crea el registro: términos y privacidad siempre; de 14 a 17 años, además
 * el del tutor con su correo opcional (FR-006). Un menor de 14 o una edad inválida no se
 * registran: la capa de aplicación los rechaza antes de llegar aquí.
 */
export function consentimientosDeRegistro(
  evaluacion: EvaluacionEdad,
  versiones: Record<TipoDocumento, number>,
  emailTutor?: string | null,
): ConsentimientoNuevo[] {
  if (evaluacion !== 'adulto' && evaluacion !== 'requiere_tutor') {
    throw new Error(`No se puede registrar con la evaluación de edad "${evaluacion}".`);
  }
  const base: ConsentimientoNuevo[] = [
    { tipo: 'terminos', version: versiones.terminos, emailTutor: null },
    { tipo: 'privacidad', version: versiones.privacidad, emailTutor: null },
  ];
  if (evaluacion === 'requiere_tutor') {
    base.push({ tipo: 'tutor', version: versiones.privacidad, emailTutor: emailTutor ?? null });
  }
  return base;
}

/**
 * FR-012 de F05b: al aceptar una versión nueva de la política de privacidad, quien tiene de 14 a
 * 17 años (con el año de nacimiento al momento de aceptar) vuelve a declarar que su tutor lo
 * autoriza, igual que en el registro. Sin año de nacimiento (personal creado por el
 * administrador) no se exige: el registro de postulantes y estudiantes siempre lo pide.
 */
export function requiereDeclaracionTutor(
  pendientes: readonly VersionDocumento[],
  anioNacimiento: number | null | undefined,
  anioActual: number,
): boolean {
  if (!pendientes.some(({ tipo }) => tipo === 'privacidad')) return false;
  if (anioNacimiento === null || anioNacimiento === undefined) return false;
  return evaluarEdad(anioNacimiento, anioActual) === 'requiere_tutor';
}
