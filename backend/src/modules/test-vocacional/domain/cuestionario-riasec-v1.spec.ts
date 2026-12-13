import {
  CUESTIONARIO_RIASEC_V1,
  CUESTIONARIO_VIGENTE,
  DIMENSIONES,
} from './cuestionario-riasec-v1';

const { items, escala, version } = CUESTIONARIO_RIASEC_V1;

describe('cuestionario riasec-v1', () => {
  it('es la versión vigente', () => {
    expect(version).toBe('riasec-v1');
    expect(CUESTIONARIO_VIGENTE).toBe(CUESTIONARIO_RIASEC_V1);
  });

  it('tiene 42 ítems, 7 por dimensión', () => {
    expect(items).toHaveLength(42);
    for (const d of DIMENSIONES) {
      expect(items.filter((i) => i.dimension === d)).toHaveLength(7);
    }
  });

  it('cada página de 6 tiene una actividad de cada dimensión, en orden R-I-A-S-E-C', () => {
    for (let pagina = 0; pagina < 7; pagina++) {
      const dims = items.slice(pagina * 6, pagina * 6 + 6).map((i) => i.dimension);
      expect(dims).toEqual([...DIMENSIONES]);
    }
  });

  it('ids del 1 al 42 y textos únicos, sin espacios sobrantes ni punto final', () => {
    expect(items.map((i) => i.id)).toEqual(Array.from({ length: 42 }, (_, i) => i + 1));
    expect(new Set(items.map((i) => i.texto.toLowerCase())).size).toBe(42);
    for (const { texto } of items) {
      expect(texto).toBe(texto.trim());
      expect(texto).not.toMatch(/\.$/);
      expect(texto.length).toBeLessThanOrEqual(80);
    }
  });

  it('escala de 5 puntos del 1 al 5', () => {
    expect(escala.map((o) => o.valor)).toEqual([1, 2, 3, 4, 5]);
    expect(escala[0]!.texto).toBe('No me gusta nada');
    expect(escala[4]!.texto).toBe('Me encanta');
  });

  it('no se puede modificar en tiempo de ejecución', () => {
    expect(Object.isFrozen(CUESTIONARIO_RIASEC_V1)).toBe(true);
    expect(Object.isFrozen(items)).toBe(true);
  });
});
