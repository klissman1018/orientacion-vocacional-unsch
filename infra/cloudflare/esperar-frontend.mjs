#!/usr/bin/env node
// Espera a que el borde sirva la versión recién publicada del frontend (F02, T051).
//
//   node infra/cloudflare/esperar-frontend.mjs <base> <dist> [--retirada]
//   node infra/cloudflare/esperar-frontend.mjs https://staging.impulsov.com frontend/dist
//
// Tras `wrangler deploy`, durante unos instantes el borde puede mezclar versiones: un
// `index.html` de una versión pide *chunks* que la otra no tiene y, como Workers responde a
// cualquier ruta inexistente con `index.html` (`not_found_handling: single-page-application`), el
// navegador recibe HTML en lugar de JavaScript ("Failed to load module script … MIME type
// text/html"). Este script compara lo publicado con `dist/`:
//   - `GET /` devuelve exactamente el `index.html` local;
//   - cada archivo de `dist/assets/` responde 200 y no es HTML.
// Exige `CONSECUTIVAS` comprobaciones completas seguidas (cada una puede caer en otro nodo del
// borde) y reintenta cada `INTERVALO_MS` hasta `LIMITE_MS`. Solo hace GET y solo imprime conteos
// y nombres de archivos públicos.
//
// Con `--retirada` (tras `wrangler rollback`) espera lo contrario: que `GET /` ya NO sirva el
// `index.html` de `dist/` (la versión retirada). No comprueba los archivos de la versión anterior,
// porque no se conservan.

import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const LIMITE_MS = 3 * 60_000;
export const INTERVALO_MS = 10_000;
export const CONSECUTIVAS = 3;

/** Lo que se espera ver publicado: el `index.html` y las rutas de `dist/assets/`. */
export async function leerDist(dist) {
  const indice = await readFile(join(dist, 'index.html'), 'utf8');
  const archivos = (await readdir(join(dist, 'assets'))).map((nombre) => `/assets/${nombre}`);
  return { indice, archivos };
}

const obtener = (fetchFn, url) =>
  fetchFn(url, { method: 'GET', redirect: 'manual', headers: { 'Cache-Control': 'no-cache' } });

/** Una comprobación completa. Devuelve la lista de problemas (vacía si todo coincide). */
export async function comprobar({
  base,
  indice,
  archivos,
  retirada = false,
  fetch: fetchFn = globalThis.fetch,
}) {
  const problemas = [];
  try {
    const raiz = await obtener(fetchFn, `${base}/`);
    const cuerpo = raiz.status === 200 ? await raiz.text() : '';
    const igual = cuerpo.trim() === indice.trim();
    if (raiz.status !== 200) problemas.push(`/ respondió ${raiz.status}`);
    else if (retirada && igual) problemas.push('/ aún sirve la versión retirada');
    else if (!retirada && !igual) problemas.push('/ sirve otro index.html');
  } catch {
    problemas.push('/ sin respuesta');
  }
  if (retirada) return problemas;
  const resultados = await Promise.all(
    archivos.map(async (ruta) => {
      try {
        const respuesta = await obtener(fetchFn, `${base}${ruta}`);
        await respuesta.arrayBuffer();
        const tipo = respuesta.headers.get('content-type') ?? '';
        if (respuesta.status !== 200) return `${ruta} respondió ${respuesta.status}`;
        if (tipo.includes('text/html')) return `${ruta} no existe (devuelve index.html)`;
        return null;
      } catch {
        return `${ruta} sin respuesta`;
      }
    }),
  );
  return problemas.concat(resultados.filter(Boolean));
}

/** Reintenta hasta `consecutivas` comprobaciones correctas seguidas, o falla al agotar el tiempo. */
export async function esperar({
  base,
  indice,
  archivos,
  retirada = false,
  fetch: fetchFn = globalThis.fetch,
  dormir = (ms) => new Promise((resolver) => setTimeout(resolver, ms)),
  ahora = () => Date.now(),
  log = (linea) => console.error(linea),
  limite = LIMITE_MS,
  intervalo = INTERVALO_MS,
  consecutivas = CONSECUTIVAS,
}) {
  const inicio = ahora();
  let seguidas = 0;
  for (;;) {
    const problemas = await comprobar({ base, indice, archivos, retirada, fetch: fetchFn });
    if (problemas.length === 0) {
      seguidas += 1;
      const que = retirada
        ? 'ya no sirve la versión retirada'
        : `index.html y ${archivos.length} archivos coinciden`;
      log(`✓ ${base}: ${que} (${seguidas}/${consecutivas})`);
      if (seguidas >= consecutivas) return;
    } else {
      seguidas = 0;
      log(
        `… ${base}: ${problemas.length} diferencia(s), p. ej. ${problemas.slice(0, 3).join('; ')}`,
      );
    }
    if (ahora() - inicio + intervalo > limite) {
      throw new Error(
        `${base} ${retirada ? 'sigue sirviendo la versión retirada' : 'no sirve la versión publicada'} tras ${Math.round(limite / 1000)} s` +
          (problemas.length ? `: ${problemas.slice(0, 5).join('; ')}` : ''),
      );
    }
    await dormir(problemas.length === 0 ? 2_000 : intervalo);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const argumentos = process.argv.slice(2);
  const retirada = argumentos.includes('--retirada');
  const [base, dist] = argumentos.filter((a) => !a.startsWith('--'));
  if (!/^https:\/\/[^/]+$/.test(base ?? '') || !dist) {
    console.error(
      'Uso: node infra/cloudflare/esperar-frontend.mjs https://<host> <dist> [--retirada]',
    );
    process.exit(1);
  }
  try {
    await esperar({ base, retirada, ...(await leerDist(dist)) });
  } catch (error) {
    console.error(`✖ ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
