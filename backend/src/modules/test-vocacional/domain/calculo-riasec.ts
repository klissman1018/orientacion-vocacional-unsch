/**
 * Cálculo del resultado RIASEC (F05b, FR-005 a FR-008). Funciones puras, sin dependencias.
 */
import {
  type Cuestionario,
  DIMENSIONES,
  type Dimension,
  VALOR_MAXIMO,
  VALOR_MINIMO,
} from './cuestionario-riasec-v1';

/** Puntaje de 0 a 100 por dimensión. */
export type Puntajes = Record<Dimension, number>;

/** Umbral provisional (FR-007): menos de esta distancia entre el máximo y el mínimo. */
export const UMBRAL_POCO_DIFERENCIADO = 15;
export const MAX_CARRERAS_SUGERIDAS = 5;

export interface PerfilCarrera {
  id: string;
  nombre: string;
  /** Pesos de 0 a 1 por dimensión. */
  pesos: Record<Dimension, number>;
}

export interface CarreraSugerida {
  id: string;
  nombre: string;
  codigo: string;
}

export interface CodigoRiasec {
  codigo: string;
  /** Dimensiones empatadas que afectan al código, en orden R-I-A-S-E-C. Vacío si no hay. */
  empates: Dimension[];
}

export interface Interpretacion extends CodigoRiasec {
  pocoDiferenciado: boolean;
  carreras: CarreraSugerida[];
}

/** `true` si hay exactamente una respuesta entera de 1 a 5 por ítem. */
export function respuestasValidas(cuestionario: Cuestionario, respuestas: unknown): boolean {
  return (
    Array.isArray(respuestas) &&
    respuestas.length === cuestionario.items.length &&
    respuestas.every(
      (r) => Number.isInteger(r) && (r as number) >= VALOR_MINIMO && (r as number) <= VALOR_MAXIMO,
    )
  );
}

/**
 * Suma las respuestas de cada dimensión y la lleva a 0–100 (FR-005):
 * `round((bruto − mínimo) / (máximo − mínimo) × 100)`.
 */
export function calcularPuntajes(
  cuestionario: Cuestionario,
  respuestas: readonly number[],
): Puntajes {
  if (!respuestasValidas(cuestionario, respuestas)) {
    throw new Error('Las respuestas no corresponden al cuestionario.');
  }
  const brutos = Object.fromEntries(DIMENSIONES.map((d) => [d, 0])) as Puntajes;
  const cantidad = Object.fromEntries(DIMENSIONES.map((d) => [d, 0])) as Puntajes;
  cuestionario.items.forEach((item, i) => {
    brutos[item.dimension] += respuestas[i]!;
    cantidad[item.dimension] += 1;
  });
  return Object.fromEntries(
    DIMENSIONES.map((d) => {
      const minimo = cantidad[d] * VALOR_MINIMO;
      const maximo = cantidad[d] * VALOR_MAXIMO;
      return [d, Math.round(((brutos[d] - minimo) / (maximo - minimo)) * 100)];
    }),
  ) as Puntajes;
}

/**
 * Las 3 dimensiones con mayor valor (FR-006). Los empates se ordenan R-I-A-S-E-C y se informan
 * las dimensiones empatadas cuyo orden decide alguna letra del código.
 */
export function codigoRiasec(valores: Record<Dimension, number>): CodigoRiasec {
  const orden = [...DIMENSIONES].sort(
    (a, b) => valores[b] - valores[a] || DIMENSIONES.indexOf(a) - DIMENSIONES.indexOf(b),
  );
  const tres = orden.slice(0, 3);
  const valoresDelCodigo = new Set(tres.map((d) => valores[d]));
  const empates = DIMENSIONES.filter(
    (d) =>
      valoresDelCodigo.has(valores[d]) &&
      DIMENSIONES.some((otra) => otra !== d && valores[otra] === valores[d]),
  );
  return { codigo: tres.join(''), empates };
}

/** Perfil poco diferenciado (FR-007): intereses muy parejos. */
export function esPocoDiferenciado(puntajes: Puntajes): boolean {
  const valores = DIMENSIONES.map((d) => puntajes[d]);
  return Math.max(...valores) - Math.min(...valores) < UMBRAL_POCO_DIFERENCIADO;
}

/**
 * Correlación de Pearson entre dos perfiles: similitud coseno de los vectores centrados en su
 * media. Compara la forma del perfil, no su nivel. 0 si alguno es plano.
 */
export function correlacion(a: Record<Dimension, number>, b: Record<Dimension, number>): number {
  const va = DIMENSIONES.map((d) => a[d]);
  const vb = DIMENSIONES.map((d) => b[d]);
  const media = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length;
  const ma = media(va);
  const mb = media(vb);
  let producto = 0;
  let normaA = 0;
  let normaB = 0;
  for (let i = 0; i < va.length; i++) {
    const da = va[i]! - ma;
    const db = vb[i]! - mb;
    producto += da * db;
    normaA += da * da;
    normaB += db * db;
  }
  if (normaA === 0 || normaB === 0) return 0;
  return producto / Math.sqrt(normaA * normaB);
}

/**
 * Hasta 5 carreras con correlación positiva, de mayor a menor; los empates por nombre (FR-008).
 * La correlación se redondea para que diferencias de coma flotante no decidan el orden.
 */
export function sugerirCarreras(
  puntajes: Puntajes,
  carreras: readonly PerfilCarrera[],
  maximo = MAX_CARRERAS_SUGERIDAS,
): CarreraSugerida[] {
  return carreras
    .map((carrera) => ({
      carrera,
      afinidad: Math.round(correlacion(puntajes, carrera.pesos) * 1e6) / 1e6,
    }))
    .filter(({ afinidad }) => afinidad > 0)
    .sort(
      (x, y) => y.afinidad - x.afinidad || x.carrera.nombre.localeCompare(y.carrera.nombre, 'es'),
    )
    .slice(0, maximo)
    .map(({ carrera }) => ({
      id: carrera.id,
      nombre: carrera.nombre,
      codigo: codigoRiasec(carrera.pesos).codigo,
    }));
}

/** Código, empates, perfil poco diferenciado y carreras: sin carreras si el perfil es plano. */
export function interpretar(
  puntajes: Puntajes,
  carreras: readonly PerfilCarrera[],
): Interpretacion {
  const pocoDiferenciado = esPocoDiferenciado(puntajes);
  return {
    ...codigoRiasec(puntajes),
    pocoDiferenciado,
    carreras: pocoDiferenciado ? [] : sugerirCarreras(puntajes, carreras),
  };
}
