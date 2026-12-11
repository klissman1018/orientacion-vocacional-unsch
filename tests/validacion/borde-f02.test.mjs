// Pruebas de borde-f02.mjs que no necesitan red (node --test, en `npm run test:infra`).
// Fila 13: el HTML que recibe un navegador no trae scripts que no sean del propio sitio. Cloudflare
// puede inyectarlos desde el panel (Web Analytics, 2026-12-11) y la CSP `script-src 'self'` los
// bloquearía.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { FILAS, scriptsAjenos } from './borde-f02.mjs';

const ORIGEN = 'https://staging.impulsov.com';
const VITE = `<!doctype html><html lang="es"><head>
<script type="module" crossorigin src="/assets/index-DqqMXy3e.js"></script>
<link rel="stylesheet" crossorigin href="/assets/index-a1b2.css"></head><body><div id="root"></div></body></html>`;
const BEACON =
  '<script defer src="https://static.cloudflareinsights.com/beacon.min.js/vce701823" data-cf-beacon=\'{"token":"x"}\'></script>';

describe('scriptsAjenos', () => {
  it('el index.html de Vite no tiene scripts ajenos', () => {
    assert.deepEqual(scriptsAjenos(VITE, ORIGEN), []);
  });

  it('detecta el beacon de Cloudflare Web Analytics', () => {
    const html = VITE.replace('</body>', `${BEACON}</body>`);
    assert.deepEqual(scriptsAjenos(html, ORIGEN), [
      'https://static.cloudflareinsights.com/beacon.min.js/vce701823',
    ]);
  });

  it('detecta URL sin esquema (//) y otros orígenes, y acepta los propios absolutos', () => {
    const html = `<script src="//cdn.ejemplo.test/a.js"></script>
      <SCRIPT SRC='https://otro.test/b.js'></SCRIPT>
      <script src="https://staging.impulsov.com/assets/c.js"></script>
      <script src="/cdn-cgi/scripts/x/email-decode.min.js"></script>`;
    assert.deepEqual(scriptsAjenos(html, ORIGEN), [
      'https://cdn.ejemplo.test/a.js',
      'https://otro.test/b.js',
    ]);
  });

  it('un script en línea también cuenta: la CSP lo bloquearía', () => {
    const html = VITE.replace('</body>', '<script>window.x = 1</script></body>');
    assert.deepEqual(scriptsAjenos(html, ORIGEN), ['script en línea']);
  });

  it('un bloque de datos (application/json o ld+json) no es un script', () => {
    const html = VITE.replace('</body>', '<script type="application/ld+json">{}</script></body>');
    assert.deepEqual(scriptsAjenos(html, ORIGEN), []);
  });
});

describe('fila 13', () => {
  const fila = FILAS.find((f) => f.fila === 13);

  /** Borde simulado: inyecta `extra` solo si la petición parece de un navegador. */
  function borde(extra = '') {
    const peticiones = [];
    const fetch = async (url, opciones = {}) => {
      peticiones.push({ url, cabeceras: opciones.headers ?? {} });
      const navegador = /Mozilla/.test(opciones.headers?.['User-Agent'] ?? '');
      const html = navegador ? VITE.replace('</body>', `${extra}</body>`) : VITE;
      return new Response(html, { headers: { 'content-type': 'text/html' } });
    };
    return { fetch, peticiones };
  }

  it('aplica a los dos entornos y sin opciones (también en verificar-borde.yml)', () => {
    assert.deepEqual(fila.entornos, ['produccion', 'staging']);
    assert.equal(fila.opcion, undefined);
  });

  it('pide / y /ingresar con cabeceras de navegador, y pasa sin scripts ajenos', async () => {
    const { fetch, peticiones } = borde();
    assert.equal(await fila.probar({ host: 'staging.impulsov.com', fetch }), null);
    assert.deepEqual(
      peticiones.map((p) => new URL(p.url).pathname),
      ['/', '/ingresar'],
    );
    for (const { cabeceras } of peticiones) {
      assert.match(cabeceras['User-Agent'], /Mozilla\/5\.0/);
      assert.match(cabeceras.Accept, /text\/html/);
    }
  });

  it('falla con la URL del script inyectado', async () => {
    const { fetch } = borde(BEACON);
    const motivo = await fila.probar({ host: 'impulsov.com', fetch });
    assert.match(motivo, /^\/: /);
    assert.match(motivo, /static\.cloudflareinsights\.com\/beacon\.min\.js/);
  });

  it('una respuesta que no es 200 es un fallo', async () => {
    const fetch = async () => new Response('', { status: 503 });
    assert.match(await fila.probar({ host: 'impulsov.com', fetch }), /503/);
  });
});
