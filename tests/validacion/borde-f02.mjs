/**
 * Comprueba el comportamiento observable del borde (F02, contracts/borde-cloudflare.md §8).
 * Sin dependencias: `fetch` de Node 22 con `redirect: 'manual'`. Solo hace GET, nunca escribe.
 *
 *   node tests/validacion/borde-f02.mjs                                  → producción
 *   node tests/validacion/borde-f02.mjs --base=https://staging.impulsov.com → staging
 *
 * Filas de esta versión (T032): 1, 2, 3 y 8. T053 añade las filas 4–6 y 12 (caché), y T060 las
 * filas 7, 9, 10 y 11 con sus opciones (`--incluir-limite`, `--ssllabs`).
 * Imprime una línea ✓/✗ por fila y sale con 1 si alguna falla.
 */
import { pathToFileURL } from 'node:url';

const HSTS_MINIMO = 15_552_000; // 180 días: lo mínimo que acepta SSL Labs para A+

/** Entorno de la base: `staging.impulsov.com` → staging; cualquier otro host → produccion. */
export function entornoDe(base) {
  return new URL(base).hostname.startsWith('staging.') ? 'staging' : 'produccion';
}

const obtener = (fetchFn, url) =>
  fetchFn(url, { method: 'GET', redirect: 'manual', headers: { 'Cache-Control': 'no-cache' } });

function esperarRedireccion(respuesta, destino) {
  const ubicacion = respuesta.headers.get('location');
  if (respuesta.status !== 301) return `se esperaba 301 y llegó ${respuesta.status}`;
  if (ubicacion !== destino) return `redirige a ${ubicacion}, no a ${destino}`;
  return null;
}

/**
 * Filas del contrato. Cada una indica en qué entornos aplica y devuelve `null` si pasa o el
 * motivo del fallo.
 */
export const FILAS = [
  {
    fila: 1,
    titulo: 'HTTP redirige a HTTPS con la misma ruta',
    entornos: ['produccion', 'staging'],
    async probar({ host, fetch }) {
      const respuesta = await obtener(fetch, `http://${host}/ingresar`);
      return esperarRedireccion(respuesta, `https://${host}/ingresar`);
    },
  },
  {
    fila: 2,
    titulo: 'www redirige al dominio raíz conservando ruta y consulta',
    entornos: ['produccion'],
    async probar({ fetch }) {
      const respuesta = await obtener(fetch, 'https://www.impulsov.com/perfil?x=1');
      return esperarRedireccion(respuesta, 'https://impulsov.com/perfil?x=1');
    },
  },
  {
    fila: 3,
    titulo: 'una ruta de la SPA responde 200 HTML con HSTS',
    entornos: ['produccion', 'staging'],
    async probar({ host, fetch }) {
      const respuesta = await obtener(fetch, `https://${host}/perfil`);
      if (respuesta.status !== 200) return `se esperaba 200 y llegó ${respuesta.status}`;
      const tipo = respuesta.headers.get('content-type') ?? '';
      if (!tipo.includes('text/html')) return `content-type ${tipo}, no text/html`;
      const hsts = respuesta.headers.get('strict-transport-security') ?? '';
      const maxAge = Number(/max-age=(\d+)/i.exec(hsts)?.[1] ?? 0);
      if (maxAge < HSTS_MINIMO) return `HSTS con max-age ${maxAge} (< ${HSTS_MINIMO})`;
      if (!/includesubdomains/i.test(hsts)) return 'HSTS sin includeSubDomains';
      return null;
    },
  },
  {
    fila: 8,
    titulo: 'staging no se indexa (X-Robots-Tag) y producción sí',
    entornos: ['produccion', 'staging'],
    async probar({ host, entorno, fetch }) {
      const respuesta = await obtener(fetch, `https://${host}/`);
      const robots = (respuesta.headers.get('x-robots-tag') ?? '').toLowerCase();
      if (entorno === 'staging') {
        return robots.includes('noindex') && robots.includes('nofollow')
          ? null
          : `x-robots-tag "${robots}", se esperaba "noindex, nofollow"`;
      }
      return robots.includes('noindex') ? `producción tiene x-robots-tag "${robots}"` : null;
    },
  },
];

/** Ejecuta las filas del entorno y devuelve el código de salida. */
export async function ejecutar(argumentos, { fetch = globalThis.fetch, log = console.log } = {}) {
  const base = (argumentos.find((a) => a.startsWith('--base=')) ?? '--base=https://impulsov.com')
    .slice('--base='.length)
    .replace(/\/+$/, '');
  const host = new URL(base).hostname;
  const entorno = entornoDe(base);
  log(`Borde F02 · ${entorno} (${host})`);

  let fallos = 0;
  for (const fila of FILAS.filter((f) => f.entornos.includes(entorno))) {
    let motivo;
    try {
      motivo = await fila.probar({ host, entorno, fetch });
    } catch (error) {
      motivo = `error de red: ${error instanceof Error ? (error.cause?.code ?? error.message) : error}`;
    }
    if (motivo) fallos += 1;
    log(
      `${motivo ? '✗' : '✓'} ${String(fila.fila).padStart(2)} · ${fila.titulo}${motivo ? ` — ${motivo}` : ''}`,
    );
  }
  log(fallos === 0 ? 'Todo en verde.' : `${fallos} fila(s) con fallos.`);
  return fallos === 0 ? 0 : 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = await ejecutar(process.argv.slice(2));
}
