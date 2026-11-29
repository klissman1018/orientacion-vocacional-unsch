import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/** Casos compartidos con el frontend (research R-15): `tests/fixtures/reglas-validacion.json`. */
export interface CasosCampo<T = unknown> {
  validos: T[];
  invalidos: T[];
}

export interface ReglasValidacion {
  anioActual: number;
  email: CasosCampo<string> & { normalizaciones: { entrada: string; salida: string }[] };
  password: CasosCampo<string> & {
    reglas: { valor: string; minimo: boolean; letra: boolean; numero: boolean }[];
  };
  [campo: string]: unknown;
}

export const RUTA_REGLAS = resolve(
  __dirname,
  '..',
  '..',
  '..',
  'tests',
  'fixtures',
  'reglas-validacion.json',
);

export function leerReglasValidacion(): ReglasValidacion {
  return JSON.parse(readFileSync(RUTA_REGLAS, 'utf8')) as ReglasValidacion;
}
