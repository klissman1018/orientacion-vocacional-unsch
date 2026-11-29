import { leerReglasValidacion } from '../../../../test/fixtures/reglas-validacion';
import { anioActualLima, evaluarEdad } from './politica-edad';

const casos = leerReglasValidacion() as ReturnType<typeof leerReglasValidacion> & {
  anioNacimiento: {
    validos: unknown[];
    invalidos: unknown[];
    menoresDe14: number[];
    requiereTutor: number[];
    noRequiereTutor: number[];
  };
};
const { anioActual } = casos;

describe('evaluarEdad (año actual inyectado: 2026)', () => {
  it('2012 → 14 años: permitido con tutor', () => {
    expect(evaluarEdad(2012, 2026)).toBe('requiere_tutor');
  });

  it('2013 → menor_de_14', () => {
    expect(evaluarEdad(2013, 2026)).toBe('menor_de_14');
  });

  it('2008 → adulto (18 años)', () => {
    expect(evaluarEdad(2008, 2026)).toBe('adulto');
  });

  it('1925 → inválido (más de 100 años)', () => {
    expect(evaluarEdad(1925, 2026)).toBe('invalido');
    expect(evaluarEdad(1926, 2026)).toBe('adulto');
  });

  it('un año futuro, decimal o que no es número → inválido', () => {
    expect(evaluarEdad(2030, 2026)).toBe('invalido');
    expect(evaluarEdad(2010.5, 2026)).toBe('invalido');
    expect(evaluarEdad(Number.NaN, 2026)).toBe('invalido');
  });

  describe('casos compartidos (tests/fixtures/reglas-validacion.json)', () => {
    it.each(casos.anioNacimiento.menoresDe14)('%i → menor_de_14', (anio) => {
      expect(evaluarEdad(anio, anioActual)).toBe('menor_de_14');
    });

    it.each(casos.anioNacimiento.requiereTutor)('%i → requiere_tutor', (anio) => {
      expect(evaluarEdad(anio, anioActual)).toBe('requiere_tutor');
    });

    it.each(casos.anioNacimiento.noRequiereTutor)('%i → adulto', (anio) => {
      expect(evaluarEdad(anio, anioActual)).toBe('adulto');
    });

    it.each(casos.anioNacimiento.validos)('%j es un año aceptado', (anio) => {
      expect(['requiere_tutor', 'adulto']).toContain(evaluarEdad(anio as number, anioActual));
    });

    it.each(casos.anioNacimiento.invalidos)('%j no es un año aceptado', (anio) => {
      expect(['menor_de_14', 'invalido']).toContain(evaluarEdad(anio as number, anioActual));
    });
  });
});

describe('anioActualLima', () => {
  it('usa la zona America/Lima (UTC−5), no la del servidor', () => {
    // 1 de enero 03:00 UTC = 31 de diciembre 22:00 en Lima.
    expect(anioActualLima(new Date('2027-01-01T03:00:00Z'))).toBe(2026);
    expect(anioActualLima(new Date('2027-01-01T06:00:00Z'))).toBe(2027);
  });
});
