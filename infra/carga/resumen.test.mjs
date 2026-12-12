// Pruebas de resumen.mjs (node --test, sin red).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { checksFallidos, ejecutar, evaluarUmbral, filas } from './resumen.mjs';

const AUTH = {
  metrics: {
    'http_req_duration{endpoint:login}': {
      avg: 400,
      'p(95)': 812.4,
      thresholds: { 'p(95)<1000': false },
    },
    'http_req_duration{endpoint:sesion}': {
      avg: 300,
      'p(95)': 620,
      thresholds: { 'p(95)<500': true },
    },
    http_req_failed: { passes: 3, fails: 997, value: 0.003, thresholds: { 'rate<0.01': false } },
    http_reqs: { count: 1000, rate: 50 },
  },
};

describe('resumen de carga', () => {
  it('evalúa los umbrales con los valores exportados (no con la marca de k6)', () => {
    assert.deepEqual(evaluarUmbral('p(95)<1000', { 'p(95)': 812.4 }), {
      valor: 812.4,
      cumple: true,
    });
    assert.equal(evaluarUmbral('p(95)<500', { 'p(95)': 620 }).cumple, false);
    assert.equal(evaluarUmbral('rate<0.01', { value: 0.003 }).cumple, true);
    assert.equal(evaluarUmbral('rate>0.99', { value: 0.95 }).cumple, false);
    assert.equal(evaluarUmbral('count>3', { count: 4 }).cumple, undefined);
  });

  it('una fila por umbral, con ms o % según la métrica', () => {
    const f = filas('auth', AUTH);
    assert.deepEqual(
      f.map((x) => [x.metrica, x.valor, x.cumple]),
      [
        ['http_req_duration{endpoint:login}', '812 ms', true],
        ['http_req_duration{endpoint:sesion}', '620 ms', false],
        ['http_req_failed', '0.30 %', true],
      ],
    );
  });

  it('sale con 1 si un umbral falla o falta un archivo, y con 0 si todo cumple', () => {
    const salida = [];
    const leer = (p) => {
      if (p.endsWith('falta.json')) throw new Error('ENOENT');
      return JSON.stringify(p.endsWith('auth.json') ? AUTH : { metrics: {} });
    };
    assert.equal(ejecutar(['r/auth.json'], { leer, imprimir: (l) => salida.push(l) }), 1);
    assert.equal(ejecutar(['r/vacio.json', 'r/falta.json'], { leer, imprimir: () => {} }), 1);
    const bien = structuredClone(AUTH);
    bien.metrics['http_req_duration{endpoint:sesion}']['p(95)'] = 410;
    assert.equal(
      ejecutar(['auth.json'], { leer: () => JSON.stringify(bien), imprimir: () => {} }),
      0,
    );
    assert.ok(salida.join('\n').includes('| auth | `http_req_duration{endpoint:login}` |'));
  });
});

describe('checks con fallos', () => {
  const EXPORTADO = {
    metrics: {},
    root_group: {
      checks: {
        a: { name: 'login 200', passes: 50, fails: 50 },
        b: { name: 'sesion 200', passes: 100, fails: 0 },
      },
      groups: { g: { checks: { c: { name: 'logout 204', passes: 9, fails: 1 } }, groups: {} } },
    },
  };

  it('lista solo los checks con fallos, también dentro de grupos', () => {
    assert.deepEqual(checksFallidos('auth', EXPORTADO), [
      { archivo: 'auth', check: 'login 200', passes: 50, fails: 50 },
      { archivo: 'auth', check: 'logout 204', passes: 9, fails: 1 },
    ]);
  });

  it('el resumen incluye la tabla de checks con su porcentaje', () => {
    const salida = [];
    ejecutar(['auth.json'], {
      leer: () => JSON.stringify(EXPORTADO),
      imprimir: (l) => salida.push(l),
    });
    assert.ok(salida.join('\n').includes('| auth | login 200 | 50 | 50 | 50.0 % |'));
  });
});

describe('unidades', () => {
  it('ms solo en métricas de tiempo; login_restantes es un número', () => {
    const f = filas('auth', {
      metrics: {
        login_restantes: { min: 17, thresholds: { 'min>=10': false } },
        iteration_duration: { 'p(95)': 1234.4, thresholds: { 'p(95)<5000': false } },
        'http_req_waiting{endpoint:login}': { 'p(95)': 300.2, thresholds: { 'p(95)<900': false } },
        cache_hit: { value: 0.97, thresholds: { 'rate>0.9': false } },
        media_rara: { avg: 2.5, thresholds: { 'avg<3': false } },
      },
    });
    assert.deepEqual(Object.fromEntries(f.map((x) => [x.metrica, x.valor])), {
      login_restantes: '17',
      iteration_duration: '1234 ms',
      'http_req_waiting{endpoint:login}': '300 ms',
      cache_hit: '97.00 %',
      media_rara: '2.50',
    });
  });
});
