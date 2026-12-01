// Pruebas de esperar-frontend.mjs con el borde simulado (node --test, sin red).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { comprobar, esperar } from './esperar-frontend.mjs';

const BASE = 'https://staging.impulsov.com';
const INDICE = '<!doctype html><script type="module" src="/assets/index-NUEVO.js"></script>';
const ARCHIVOS = ['/assets/index-NUEVO.js', '/assets/Registro-NUEVO.js'];

const js = () => new Response('export {}', { headers: { 'content-type': 'text/javascript' } });
const html = (cuerpo) => new Response(cuerpo, { headers: { 'content-type': 'text/html' } });

/** Borde simulado: `servir(ruta, intento)` decide la respuesta de cada GET. */
function borde(servir) {
  const intentos = new Map();
  return async (url) => {
    const ruta = new URL(url).pathname;
    const n = (intentos.get(ruta) ?? 0) + 1;
    intentos.set(ruta, n);
    return servir(ruta, n);
  };
}

/** Versión nueva completa. */
const nueva = (ruta) => (ruta === '/' ? html(INDICE) : js());

function reloj() {
  let t = 0;
  return { ahora: () => t, dormir: async (ms) => void (t += ms), tiempo: () => t };
}

describe('comprobar', () => {
  it('sin diferencias cuando se sirve la versión publicada', async () => {
    const fetch = borde(nueva);
    assert.deepEqual(
      await comprobar({ base: BASE, indice: INDICE, archivos: ARCHIVOS, fetch }),
      [],
    );
  });

  it('detecta un chunk que cae en el fallback de SPA (HTML en lugar de JS)', async () => {
    const fetch = borde((ruta) =>
      ruta === '/assets/Registro-NUEVO.js' ? html(INDICE) : nueva(ruta),
    );
    const problemas = await comprobar({ base: BASE, indice: INDICE, archivos: ARCHIVOS, fetch });
    assert.deepEqual(problemas, ['/assets/Registro-NUEVO.js no existe (devuelve index.html)']);
  });

  it('detecta un index.html de otra versión', async () => {
    const fetch = borde((ruta) => (ruta === '/' ? html('<!doctype html>viejo') : js()));
    const problemas = await comprobar({ base: BASE, indice: INDICE, archivos: ARCHIVOS, fetch });
    assert.deepEqual(problemas, ['/ sirve otro index.html']);
  });

  it('un error de red cuenta como diferencia y no lanza', async () => {
    const fetch = async () => {
      throw new TypeError('fetch failed');
    };
    const problemas = await comprobar({ base: BASE, indice: INDICE, archivos: ARCHIVOS, fetch });
    assert.equal(problemas.length, 3);
  });
});

describe('comprobar --retirada', () => {
  it('pasa cuando / ya no sirve la versión retirada, sin mirar sus archivos', async () => {
    const fetch = borde((ruta) => (ruta === '/' ? html('<!doctype html>anterior') : html('x')));
    assert.deepEqual(
      await comprobar({ base: BASE, indice: INDICE, archivos: ARCHIVOS, retirada: true, fetch }),
      [],
    );
  });

  it('falla mientras / sigue sirviendo la versión retirada', async () => {
    const fetch = borde(nueva);
    assert.deepEqual(
      await comprobar({ base: BASE, indice: INDICE, archivos: ARCHIVOS, retirada: true, fetch }),
      ['/ aún sirve la versión retirada'],
    );
  });
});

describe('esperar', () => {
  it('espera hasta que el borde sirve la versión nueva, con 3 comprobaciones seguidas', async () => {
    // Las 2 primeras vueltas, el chunk de registro aún no existe.
    const fetch = borde((ruta, n) =>
      ruta === '/assets/Registro-NUEVO.js' && n <= 2 ? html(INDICE) : nueva(ruta),
    );
    const { ahora, dormir } = reloj();
    const lineas = [];
    await esperar({
      base: BASE,
      indice: INDICE,
      archivos: ARCHIVOS,
      fetch,
      ahora,
      dormir,
      log: (l) => lineas.push(l),
    });
    assert.equal(lineas.filter((l) => l.startsWith('…')).length, 2);
    assert.equal(lineas.filter((l) => l.startsWith('✓')).length, 3);
  });

  it('una diferencia entre comprobaciones correctas reinicia la cuenta', async () => {
    const fetch = borde((ruta, n) =>
      ruta === '/' && n === 2 ? html('<!doctype html>viejo') : nueva(ruta),
    );
    const { ahora, dormir } = reloj();
    const lineas = [];
    await esperar({
      base: BASE,
      indice: INDICE,
      archivos: ARCHIVOS,
      fetch,
      ahora,
      dormir,
      log: (l) => lineas.push(l),
    });
    assert.deepEqual(
      lineas.map((l) => l[0]),
      ['✓', '…', '✓', '✓', '✓'],
    );
  });

  it('falla con un mensaje claro si no llega a coincidir', async () => {
    const fetch = borde((ruta) => (ruta === '/' ? html('<!doctype html>viejo') : js()));
    const { ahora, dormir } = reloj();
    await assert.rejects(
      esperar({
        base: BASE,
        indice: INDICE,
        archivos: ARCHIVOS,
        fetch,
        ahora,
        dormir,
        log: () => {},
      }),
      /no sirve la versión publicada.*otro index\.html/,
    );
  });
});
