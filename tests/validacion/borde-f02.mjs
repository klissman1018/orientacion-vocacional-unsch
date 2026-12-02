/**
 * Comprueba el comportamiento observable del borde (F02, contracts/borde-cloudflare.md §8).
 * Sin dependencias: `fetch` de Node 22 con `redirect: 'manual'`. Solo hace GET, nunca escribe.
 *
 *   node tests/validacion/borde-f02.mjs                                  → producción
 *   node tests/validacion/borde-f02.mjs --base=https://staging.impulsov.com → staging
 *
 * Filas de esta versión: 1, 2, 3 y 8 (T032), y 4, 5, 6 y 12 (caché, T053). T060 añade las filas
 * 7, 9, 10 y 11 con sus opciones (`--incluir-limite`, `--ssllabs`).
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

const PETICIONES_CACHE = 20;
const HITS_MINIMOS = 18; // SC-004
const CATALOGO = '/api/v1/carreras/opciones';

/** Host de la API del entorno. */
const apiDe = (entorno) => (entorno === 'staging' ? 'api-staging' : 'api') + '.impulsov.com';

const estadoCache = (respuesta) => (respuesta.headers.get('cf-cache-status') ?? '').toUpperCase();

/** GET normal, sin `Cache-Control: no-cache`, para medir la caché. */
async function pedir(fetchFn, url, cabeceras = {}) {
  const respuesta = await fetchFn(url, { method: 'GET', redirect: 'manual', headers: cabeceras });
  const cuerpo = await respuesta.text(); // se lee entera para reutilizar la conexión
  return { respuesta, cuerpo };
}

/** Devuelve el motivo si alguna de dos peticiones seguidas sale de la caché o es cacheable. */
async function nuncaEnCache(fetchFn, url, estado) {
  for (let i = 0; i < 2; i += 1) {
    const { respuesta } = await pedir(fetchFn, url);
    const { pathname } = new URL(url);
    if (respuesta.status !== estado) {
      return `${pathname}: se esperaba ${estado} y llegó ${respuesta.status}`;
    }
    if (estadoCache(respuesta) === 'HIT') return `${pathname}: ${estado} servido desde la caché`;
    const politica = respuesta.headers.get('cache-control') ?? '';
    if (!politica.includes('no-store')) return `${pathname}: cache-control "${politica}"`;
  }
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
    fila: 4,
    titulo: '/assets/* es immutable, y un archivo que no existe no lo es',
    entornos: ['produccion', 'staging'],
    async probar({ host, fetch }) {
      const { cuerpo } = await pedir(fetch, `https://${host}/`);
      const archivo = /\/assets\/[^"]+\.js/.exec(cuerpo)?.[0];
      if (!archivo) return 'index.html no enlaza ningún /assets/*.js';
      const { respuesta } = await pedir(fetch, `https://${host}${archivo}`);
      if (respuesta.status !== 200) return `se esperaba 200 y llegó ${respuesta.status}`;
      const politica = respuesta.headers.get('cache-control') ?? '';
      if (!politica.includes('immutable')) return `cache-control "${politica}", sin immutable`;
      // Un archivo inexistente llega como index.html: el navegador no debe guardarlo.
      const ausente = await pedir(fetch, `https://${host}/assets/no-existe-${Date.now()}.js`);
      const politicaAusente = ausente.respuesta.headers.get('cache-control') ?? '';
      if (!politicaAusente.includes('no-store')) {
        return `archivo inexistente con cache-control "${politicaAusente}", sin no-store`;
      }
      return null;
    },
  },
  {
    fila: 5,
    titulo: `catálogo y documentos legales: al menos ${HITS_MINIMOS} HIT de ${PETICIONES_CACHE}`,
    entornos: ['produccion', 'staging'],
    async probar({ entorno, fetch }) {
      for (const ruta of [CATALOGO, '/api/v1/documentos-legales/vigentes']) {
        let hits = 0;
        for (let i = 0; i < PETICIONES_CACHE; i += 1) {
          const { respuesta } = await pedir(fetch, `https://${apiDe(entorno)}${ruta}`);
          if (respuesta.status !== 200) return `${ruta}: respondió ${respuesta.status}`;
          if (estadoCache(respuesta) === 'HIT') hits += 1;
        }
        if (hits < HITS_MINIMOS) return `${ruta}: ${hits} HIT de ${PETICIONES_CACHE}`;
      }
      return null;
    },
  },
  {
    fila: 6,
    titulo: 'lo privado y los errores de la API nunca se guardan en caché',
    entornos: ['produccion', 'staging'],
    async probar({ entorno, fetch }) {
      const api = `https://${apiDe(entorno)}`;
      return (
        (await nuncaEnCache(fetch, `${api}/api/v1/auth/sesion`, 401)) ??
        (await nuncaEnCache(fetch, `${api}/api/v1/perfil`, 401)) ??
        (await nuncaEnCache(fetch, `${api}${CATALOGO}?universidad=no-existe`, 404))
      );
    },
  },
  {
    fila: 12,
    titulo: 'el catálogo pedido con Authorization nunca sale de la caché',
    entornos: ['produccion', 'staging'],
    async probar({ entorno, fetch }) {
      const url = `https://${apiDe(entorno)}${CATALOGO}`;
      await pedir(fetch, url); // deja una copia en la caché, si la hay
      // Con HTTP/1.1 el nombre llega a Cloudflare tal como se envía: se prueban las dos formas.
      for (const nombre of ['Authorization', 'authorization', 'Authorization']) {
        const { respuesta } = await pedir(fetch, url, { [nombre]: 'Bearer x' });
        if (respuesta.status >= 500 || respuesta.status === 429) {
          return `respondió ${respuesta.status}`;
        }
        if (estadoCache(respuesta) === 'HIT') return `llegó un HIT con ${nombre}`;
      }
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
