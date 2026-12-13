import { codigoRiasec } from './calculo-riasec';
import { DIMENSIONES } from './cuestionario-riasec-v1';
import { CARRERAS_RIASEC } from '../../../../prisma/seed-data/carreras-riasec';
import { CARRERAS_UNSCH } from '../../../../prisma/seed-data/carreras-unsch';

describe('mapeo RIASEC de las carreras (semilla)', () => {
  it('cubre exactamente las 31 carreras del catálogo, una vez cada una', () => {
    const slugs = CARRERAS_RIASEC.map((c) => c.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    expect([...slugs].sort()).toEqual(CARRERAS_UNSCH.map((c) => c.slug).sort());
  });

  it.each(CARRERAS_RIASEC.map((c) => [c.slug, c] as const))(
    '%s: 6 pesos de 0 a 1 y el código declarado, sin empates',
    (_slug, carrera) => {
      expect(Object.keys(carrera.pesos).sort()).toEqual([...DIMENSIONES].sort());
      for (const peso of Object.values(carrera.pesos)) {
        expect(peso).toBeGreaterThanOrEqual(0);
        expect(peso).toBeLessThanOrEqual(1);
        // decimal(3,2) en la BD.
        expect(Math.round(peso * 100) / 100).toBe(peso);
      }
      expect(codigoRiasec(carrera.pesos)).toEqual({ codigo: carrera.codigo, empates: [] });
    },
  );
});
