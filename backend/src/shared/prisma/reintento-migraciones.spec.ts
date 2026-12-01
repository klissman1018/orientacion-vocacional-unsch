import {
  type DependenciasReintento,
  type ResultadoMigracion,
  esBaseInalcanzable,
  migrarConReintento,
} from './reintento-migraciones';

const P1001: ResultadoMigracion = {
  codigo: 1,
  salida: "Error: P1001: Can't reach database server at `postgres.railway.internal:5432`",
};
const OK: ResultadoMigracion = {
  codigo: 0,
  salida: 'All migrations have been successfully applied.',
};

function preparar(resultados: ResultadoMigracion[]) {
  let reloj = 0;
  const esperas: number[] = [];
  const logs: string[] = [];
  const ejecutar = jest.fn(async () => {
    const r = resultados.shift();
    if (!r) throw new Error('sin más resultados simulados');
    return r;
  });
  const dep: DependenciasReintento = {
    ejecutar,
    esperar: async (ms) => {
      esperas.push(ms);
      reloj += ms;
    },
    ahora: () => reloj,
    log: (m) => logs.push(m),
  };
  return { dep, ejecutar, esperas, logs };
}

const OPCIONES = { esperaMaximaMs: 20_000, esperasMs: [2_000, 4_000, 8_000] };

describe('migrarConReintento', () => {
  it('a la primera: no espera ni registra nada', async () => {
    const { dep, ejecutar, esperas, logs } = preparar([OK]);
    await expect(migrarConReintento(dep, OPCIONES)).resolves.toBe(0);
    expect(ejecutar).toHaveBeenCalledTimes(1);
    expect(esperas).toEqual([]);
    expect(logs).toEqual([]);
  });

  it('reintenta P1001 con esperas crecientes hasta que la base despierta', async () => {
    const { dep, ejecutar, esperas, logs } = preparar([P1001, P1001, OK]);
    await expect(migrarConReintento(dep, OPCIONES)).resolves.toBe(0);
    expect(ejecutar).toHaveBeenCalledTimes(3);
    expect(esperas).toEqual([2_000, 4_000]);
    expect(logs.at(-1)).toContain('intento 3');
  });

  it('no reintenta otros errores', async () => {
    const fallo = { codigo: 1, salida: 'Error: P3009: migrate found failed migrations' };
    const { dep, ejecutar, esperas } = preparar([fallo]);
    await expect(migrarConReintento(dep, OPCIONES)).resolves.toBe(1);
    expect(ejecutar).toHaveBeenCalledTimes(1);
    expect(esperas).toEqual([]);
  });

  it('se rinde al superar el tiempo máximo, repitiendo la última espera', async () => {
    // 2 + 4 + 8 = 14 s; la siguiente espera (8 s, la última repetida) superaría los 20 s.
    const { dep, ejecutar, esperas, logs } = preparar([P1001, P1001, P1001, P1001]);
    await expect(migrarConReintento(dep, OPCIONES)).resolves.toBe(1);
    expect(ejecutar).toHaveBeenCalledTimes(4);
    expect(esperas).toEqual([2_000, 4_000, 8_000]);
    expect(logs.at(-1)).toContain('Se abandona');
  });
});

describe('esBaseInalcanzable', () => {
  it('reconoce P1001 y nada más', () => {
    expect(esBaseInalcanzable(P1001.salida)).toBe(true);
    expect(esBaseInalcanzable('Error: P1000: Authentication failed')).toBe(false);
    expect(esBaseInalcanzable('P10011')).toBe(false);
  });
});
