import type { Dimension } from './api';

export const ORDEN_DIMENSIONES: readonly Dimension[] = ['R', 'I', 'A', 'S', 'E', 'C'];

/** Las 6 dimensiones de Holland en palabras para jóvenes de 14 años. */
export const DIMENSIONES: Record<Dimension, { nombre: string; descripcion: string }> = {
  R: {
    nombre: 'Realista',
    descripcion: 'Te gusta hacer cosas con las manos, usar herramientas y trabajar al aire libre.',
  },
  I: {
    nombre: 'Investigador',
    descripcion: 'Te gusta descubrir por qué pasan las cosas, analizar y resolver problemas.',
  },
  A: {
    nombre: 'Artístico',
    descripcion: 'Te gusta crear, imaginar y expresarte con el arte, la música o las palabras.',
  },
  S: {
    nombre: 'Social',
    descripcion: 'Te gusta ayudar, enseñar, escuchar y trabajar con otras personas.',
  },
  E: {
    nombre: 'Emprendedor',
    descripcion: 'Te gusta liderar, convencer, organizar y tomar decisiones.',
  },
  C: {
    nombre: 'Convencional',
    descripcion: 'Te gusta el orden, seguir pasos claros y trabajar con datos y detalles.',
  },
};

/** "Social, Investigador y Artístico". */
export function nombresDelCodigo(codigo: string): string {
  const nombres = [...codigo].map((letra) => DIMENSIONES[letra as Dimension]?.nombre ?? letra);
  return nombres.length > 1
    ? `${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1]}`
    : (nombres[0] ?? '');
}
