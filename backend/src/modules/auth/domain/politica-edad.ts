/**
 * Edad y menores (research R-12, FR-005a y FR-006). Solo se guarda el año de nacimiento, así que
 * la edad es `añoActual − año`. El año actual se inyecta para poder probar la regla.
 */
export type EvaluacionEdad = 'menor_de_14' | 'requiere_tutor' | 'adulto' | 'invalido';

export const EDAD_MINIMA = 14;
export const EDAD_ADULTA = 18;
export const EDAD_MAXIMA = 100;

export function evaluarEdad(anioNacimiento: number, anioActual: number): EvaluacionEdad {
  if (!Number.isInteger(anioNacimiento)) return 'invalido';
  const edad = anioActual - anioNacimiento;
  // Un año futuro no es una edad posible.
  if (edad < 0 || edad > EDAD_MAXIMA) return 'invalido';
  if (edad < EDAD_MINIMA) return 'menor_de_14';
  if (edad < EDAD_ADULTA) return 'requiere_tutor';
  return 'adulto';
}

const FORMATO_ANIO_LIMA = new Intl.DateTimeFormat('es-PE', {
  year: 'numeric',
  timeZone: 'America/Lima',
});

/** Año calendario en Lima, sin depender de la zona horaria del servidor. */
export function anioActualLima(ahora: Date = new Date()): number {
  return Number(FORMATO_ANIO_LIMA.format(ahora));
}
