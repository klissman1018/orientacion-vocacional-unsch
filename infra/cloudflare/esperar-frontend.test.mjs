// Pruebas de esperar-frontend.mjs con el borde simulado (node --test, sin red).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { assetsDe, comprobar, esperar } from './esperar-frontend.mjs';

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

describe('assetsDe (--indice)', () => {
  it('saca las rutas de /assets/ de src y href, sin repetir ni rutas externas', () => {
    const indice =
      '<link rel="icon" href="/favicon.svg"><link rel="stylesheet" href="/assets/index-A.css">' +
      '<script type="module" src="/assets/index-A.js"></script>' +
      '<link rel="modulepreload" href="/assets/index-A.js"><script src="https://x.test/a.js"></script>';
    assert.deepEqual(assetsDe(indice), ['/assets/index-A.css', '/assets/index-A.js']);
  });

  it('con el bundle restaurado igual al retirado, la comprobación pasa a la primera', async () => {
    // Despliegue #11 de T051: el mismo commit dos veces; el rollback deja el mismo index.html.
    const fetch = borde(nueva);
    assert.deepEqual(
      await comprobar({ base: BASE, indice: INDICE, archivos: assetsDe(INDICE), fetch }),
      [],
    );
  });

  it('mientras / sirve aún la versión retirada (otra), falla', async () => {
    const ANTERIOR =
      '<!doctype html><script type="module" src="/assets/index-ANTERIOR.js"></script>';
    const fetch = borde(nueva);
    assert.deepEqual(
      await comprobar({ base: BASE, indice: ANTERIOR, archivos: assetsDe(ANTERIOR), fetch }),
      ['/ sirve otro index.html'],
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
      /no sirve la versión esperada.*otro index\.html/,
    );
  });
});
