import { CARRERAS_RIASEC } from '../../../../prisma/seed-data/carreras-riasec';
import {
  calcularPuntajes,
  codigoRiasec,
  correlacion,
  esPocoDiferenciado,
  interpretar,
  type PerfilCarrera,
  type Puntajes,
  respuestasValidas,
  sugerirCarreras,
} from './calculo-riasec';
import { CUESTIONARIO_RIASEC_V1, DIMENSIONES, type Dimension } from './cuestionario-riasec-v1';

const C = CUESTIONARIO_RIASEC_V1;

/** Respuestas en las que cada ítem de la dimensión `d` vale `valores[d]`. */
function respuestasCon(valores: Record<Dimension, number>): number[] {
  return C.items.map((item) => valores[item.dimension]);
}

const p = (R: number, I: number, A: number, S: number, E: number, Cc: number): Puntajes => ({
  R,
  I,
  A,
  S,
  E,
  C: Cc,
});

describe('respuestasValidas', () => {
  it('acepta 42 enteros de 1 a 5', () => {
    expect(respuestasValidas(C, Array(42).fill(3))).toBe(true);
  });

  it.each([
    ['no es un arreglo', 'hola'],
    ['faltan respuestas', Array(41).fill(3)],
    ['sobran respuestas', Array(43).fill(3)],
    ['valor 0', [...Array(41).fill(3), 0]],
    ['valor 6', [...Array(41).fill(3), 6]],
    ['decimal', [...Array(41).fill(3), 2.5]],
    ['texto', [...Array(41).fill(3), '3']],
    ['nulo', [...Array(41).fill(3), null]],
  ])('rechaza: %s', (_caso, respuestas) => {
    expect(respuestasValidas(C, respuestas)).toBe(false);
  });
});

describe('calcularPuntajes', () => {
  it('todo 1 → 0 y todo 5 → 100', () => {
    expect(calcularPuntajes(C, Array(42).fill(1))).toEqual(p(0, 0, 0, 0, 0, 0));
    expect(calcularPuntajes(C, Array(42).fill(5))).toEqual(p(100, 100, 100, 100, 100, 100));
  });

  it('normaliza cada dimensión por separado', () => {
    const puntajes = calcularPuntajes(C, respuestasCon({ R: 5, I: 4, A: 3, S: 2, E: 1, C: 5 }));
    expect(puntajes).toEqual(p(100, 75, 50, 25, 0, 100));
  });

  it('redondea al entero más cercano', () => {
    // R: seis 1 y un 2 → bruto 8 → (8 − 7) / 28 × 100 = 3,57 → 4.
    const respuestas = Array(42).fill(1);
    respuestas[0] = 2;
    expect(calcularPuntajes(C, respuestas).R).toBe(4);
  });

  it('suma solo los ítems de su dimensión', () => {
    const respuestas = Array(42).fill(1);
    C.items.forEach((item, i) => {
      if (item.dimension === 'S') respuestas[i] = 5;
    });
    expect(calcularPuntajes(C, respuestas)).toEqual(p(0, 0, 0, 100, 0, 0));
  });

  it('lanza un error con respuestas inválidas', () => {
    expect(() => calcularPuntajes(C, Array(10).fill(3))).toThrow();
  });
});

describe('codigoRiasec', () => {
  it('toma las 3 dimensiones mayores en orden', () => {
    expect(codigoRiasec(p(10, 80, 60, 90, 20, 30))).toEqual({ codigo: 'SIA', empates: [] });
  });

  it('desempata en el orden R-I-A-S-E-C e informa las dimensiones empatadas', () => {
    expect(codigoRiasec(p(50, 90, 50, 50, 10, 10))).toEqual({
      codigo: 'IRA',
      empates: ['R', 'A', 'S'],
    });
  });

  it('informa un empate dentro del código aunque no cambie qué letras entran', () => {
    expect(codigoRiasec(p(90, 90, 60, 10, 20, 30))).toEqual({ codigo: 'RIA', empates: ['R', 'I'] });
  });

  it('ignora los empates que quedan fuera del código', () => {
    expect(codigoRiasec(p(90, 80, 70, 10, 10, 10))).toEqual({ codigo: 'RIA', empates: [] });
  });

  it('perfil totalmente plano → RIA con las 6 empatadas', () => {
    expect(codigoRiasec(p(50, 50, 50, 50, 50, 50))).toEqual({
      codigo: 'RIA',
      empates: [...DIMENSIONES],
    });
  });
});

describe('esPocoDiferenciado', () => {
  it('es poco diferenciado si la distancia es menor que 15', () => {
    expect(esPocoDiferenciado(p(50, 60, 55, 64, 50, 52))).toBe(true);
  });

  it('no lo es con 15 o más', () => {
    expect(esPocoDiferenciado(p(50, 65, 55, 60, 50, 52))).toBe(false);
  });
});

describe('correlacion', () => {
  it('1 con un perfil de la misma forma aunque cambie la escala', () => {
    expect(correlacion(p(100, 75, 50, 25, 0, 0), p(1, 0.75, 0.5, 0.25, 0, 0))).toBeCloseTo(1);
  });

  it('−1 con el perfil opuesto', () => {
    expect(correlacion(p(100, 0, 100, 0, 100, 0), p(0, 1, 0, 1, 0, 1))).toBeCloseTo(-1);
  });

  it('0 si algún perfil es plano', () => {
    expect(correlacion(p(50, 50, 50, 50, 50, 50), p(1, 0, 0, 0, 0, 0))).toBe(0);
    expect(correlacion(p(1, 0, 0, 0, 0, 0), p(0.5, 0.5, 0.5, 0.5, 0.5, 0.5))).toBe(0);
  });
});

describe('sugerirCarreras', () => {
  const carrera = (id: string, nombre: string, pesos: Puntajes): PerfilCarrera => ({
    id,
    nombre,
    pesos,
  });

  const carreras = [
    carrera('1', 'Enfermería', p(0.5, 0.6, 0.2, 0.9, 0.3, 0.4)),
    carrera('2', 'Ingeniería Civil', p(0.9, 0.7, 0.3, 0.2, 0.4, 0.6)),
    carrera('3', 'Contabilidad', p(0.2, 0.5, 0.1, 0.3, 0.6, 0.95)),
  ];

  it('ordena por correlación y devuelve el código de cada carrera', () => {
    const sugeridas = sugerirCarreras(p(85, 70, 20, 10, 30, 50), carreras);
    expect(sugeridas.map((c) => c.nombre)).toEqual(['Ingeniería Civil', 'Contabilidad']);
    expect(sugeridas[0]).toEqual({ id: '2', nombre: 'Ingeniería Civil', codigo: 'RIC' });
  });

  it('descarta las carreras con correlación de 0 o menos', () => {
    const sugeridas = sugerirCarreras(p(10, 20, 10, 100, 20, 0), carreras);
    expect(sugeridas.map((c) => c.nombre)).toEqual(['Enfermería']);
  });

  it('desempata por nombre', () => {
    const iguales = [
      carrera('b', 'Zootecnia', p(1, 0, 0, 0, 0, 0)),
      carrera('a', 'Agronomía', p(1, 0, 0, 0, 0, 0)),
    ];
    expect(sugerirCarreras(p(100, 0, 0, 0, 0, 0), iguales).map((c) => c.id)).toEqual(['a', 'b']);
  });

  it('devuelve como máximo 5', () => {
    const muchas = Array.from({ length: 8 }, (_, i) =>
      carrera(String(i), `Carrera ${i}`, p(1, 0.1 * i, 0, 0, 0, 0)),
    );
    expect(sugerirCarreras(p(100, 50, 0, 0, 0, 0), muchas)).toHaveLength(5);
  });

  it('con el mapeo de la semilla, un perfil social sugiere carreras de servicio', () => {
    const perfiles = CARRERAS_RIASEC.map((c) => ({ id: c.slug, nombre: c.slug, pesos: c.pesos }));
    const sugeridas = sugerirCarreras(p(10, 40, 50, 100, 40, 20), perfiles).map((c) => c.id);
    expect(sugeridas).toHaveLength(5);
    expect(sugeridas).toContain('educacion-inicial');
    expect(sugeridas).not.toContain('ingenieria-de-minas');
  });
});

describe('interpretar', () => {
  const carreras: PerfilCarrera[] = [
    { id: '1', nombre: 'Biología', pesos: p(0.7, 0.95, 0.3, 0.3, 0.2, 0.4) },
  ];

  it('incluye el código, los empates y las carreras', () => {
    expect(interpretar(p(70, 100, 20, 10, 0, 40), carreras)).toEqual({
      codigo: 'IRC',
      empates: [],
      pocoDiferenciado: false,
      carreras: [{ id: '1', nombre: 'Biología', codigo: 'IRC' }],
    });
  });

  it('no sugiere carreras si el perfil es poco diferenciado', () => {
    const resultado = interpretar(p(50, 55, 50, 50, 50, 50), carreras);
    expect(resultado.pocoDiferenciado).toBe(true);
    expect(resultado.carreras).toEqual([]);
  });
});
