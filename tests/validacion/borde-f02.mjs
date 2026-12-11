/**
 * Comprueba el comportamiento observable del borde (F02, contracts/borde-cloudflare.md §8).
 * Sin dependencias: `fetch` de Node 22 con `redirect: 'manual'` y `node:https` para la fila 10.
 * Por defecto solo hace GET, nunca escribe.
 *
 *   node tests/validacion/borde-f02.mjs                                  → producción
 *   node tests/validacion/borde-f02.mjs --base=https://staging.impulsov.com → staging
 *   … --incluir-limite   fila 7: 60 POST a /auth/login en ráfaga (solo staging; bloquea la IP 10 s)
 *   … --ssllabs          fila 11: calificación de SSL Labs de los 4 hosts (tarda unos minutos)
 *   … --solo-lectura     garantiza que no se escribe nada: rechaza --incluir-limite (verificar-borde.yml)
 *
 * Filas: 1, 2, 3 y 8 (T032); 4, 5, 6 y 12 (caché, T053); 7, 9, 10 y 11 (endurecimiento, T060);
 * 13 (sin scripts inyectados por el borde, 2026-12-11).
 * Imprime una línea ✓/✗ por fila y sale con 1 si alguna falla.
 */
import { readFileSync } from 'node:fs';
import { request as peticionHttps } from 'node:https';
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

/** Destino de Railway (`CNAME` de `borde.json`) de un host propio. No es un secreto. */
export function destinoRailway(host, borde = leerBorde()) {
  const registro = borde.dns.find((r) => r.nombre === host && r.tipo === 'CNAME');
  if (!registro) throw new Error(`borde.json no tiene un CNAME para ${host}`);
  return registro.contenido;
}

const leerBorde = () =>
  JSON.parse(readFileSync(new URL('../../infra/cloudflare/borde.json', import.meta.url), 'utf8'));

/**
 * GET directo al destino de Railway, sin pasar por Cloudflare: TLS con SNI y `Host` = host propio
 * (así enruta Railway) y sin `X-Origen-Borde`. Devuelve el estado y el cuerpo.
 */
export function pedirDirecto({ destino, host, ruta }) {
  return new Promise((resolver, rechazar) => {
    const peticion = peticionHttps(
      { host: destino, servername: host, port: 443, path: ruta, method: 'GET', headers: { host } },
      (respuesta) => {
        let cuerpo = '';
        respuesta.setEncoding('utf8');
        respuesta.on('data', (trozo) => (cuerpo += trozo));
        respuesta.on('end', () => resolver({ status: respuesta.statusCode, cuerpo }));
      },
    );
    peticion.setTimeout(15_000, () => peticion.destroy(new Error('sin respuesta en 15 s')));
    peticion.on('error', rechazar);
    peticion.end();
  });
}

const codigoDe = (cuerpo) => {
  try {
    return JSON.parse(cuerpo)?.code;
  } catch {
    return undefined;
  }
};

// El contador del borde se actualiza con un retraso de "unos segundos" (documentación de
// Cloudflare). Con 60 peticiones en 7,5 s (2026-12-11), las 10 por encima del umbral de 50
// llegaron antes de que actuara. Ahora se envían tandas de 10 cada 0,8 s (≈ 12,5 por segundo):
// el umbral se cruza hacia los 4 s y quedan unos 5 s de la ventana para que el borde actúe. Se
// para en cuanto llega la primera 429 del borde, para no enviar más de lo necesario.
const MAXIMO_LOGIN = 120;
const LIMITE_RAFAGA_MS = 10_000;
const TANDA_LOGIN = 10;
const PAUSA_TANDA_MS = 800;

/** Hosts que califica SSL Labs (SC-005), los mismos con cualquier `--base`. */
export const HOSTS_SSL = [
  'impulsov.com',
  'api.impulsov.com',
  'staging.impulsov.com',
  'api-staging.impulsov.com',
];
const SSLLABS = 'https://api.ssllabs.com/api/v3/analyze';
const SSL_ESPERA_MS = 15_000;
const SSL_MAXIMO_MS = 25 * 60_000;
const SSL_PAUSA_ALTA_MS = 1_500; // `newAssessmentCoolOff` de /info es 1 s

/**
 * Califica un host en SSL Labs: pide un análisis nuevo y consulta hasta `READY`. Devuelve
 * `{ motivo, notas }`: `motivo` es `null` si todos los endpoints (cada IP de Cloudflare) tienen
 * `A` o `A+`; `notas`, las calificaciones distintas que dio SSL Labs.
 */
export async function calificarSsl(host, { fetch, dormir, ahora }) {
  const consultar = async (nuevo) => {
    const url = `${SSLLABS}?host=${host}&publish=off&all=done${nuevo ? '&startNew=on' : ''}`;
    const respuesta = await fetch(url);
    // 429 y 529: SSL Labs está saturado o hay demasiados análisis; se reintenta.
    if (respuesta.status === 429 || respuesta.status === 529 || respuesta.status === 503) {
      return { status: 'OCUPADO' };
    }
    if (!respuesta.ok) throw new Error(`SSL Labs respondió ${respuesta.status}`);
    return respuesta.json();
  };

  const inicio = ahora();
  let informe = await consultar(true);
  let iniciado = informe.status !== 'OCUPADO';
  while (informe.status !== 'READY' && informe.status !== 'ERROR') {
    if (ahora() - inicio > SSL_MAXIMO_MS) {
      return { motivo: `sin resultado tras ${SSL_MAXIMO_MS / 60_000} min`, notas: [] };
    }
    await dormir(SSL_ESPERA_MS);
    // Si SSL Labs no aceptó el análisis nuevo, se vuelve a pedir; si ya empezó, solo se consulta.
    informe = await consultar(!iniciado);
    if (informe.status !== 'OCUPADO') iniciado = true;
  }
  if (informe.status === 'ERROR') {
    return { motivo: `SSL Labs: ${informe.statusMessage ?? 'error'}`, notas: [] };
  }
  const notas = (informe.endpoints ?? []).map((e) => e.grade ?? e.statusMessage ?? '?');
  const distintas = [...new Set(notas)];
  if (notas.length === 0) return { motivo: 'SSL Labs no devolvió endpoints', notas: [] };
  const malas = notas.filter((n) => n !== 'A' && n !== 'A+');
  return {
    motivo: malas.length === 0 ? null : `calificaciones ${distintas.join(', ')}`,
    notas: distintas,
  };
}

/** Cabeceras de un navegador móvil: Cloudflare solo inyecta scripts en el HTML de navegadores. */
const NAVEGADOR = {
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'User-Agent':
    'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36',
};

const TIPOS_DE_DATOS = /^(application\/(ld\+)?json|importmap)$/i;

/**
 * Scripts del HTML que la CSP `script-src 'self'` bloquearía: los de otro origen (por URL) y los
 * scripts en línea (`'script en línea'`). Los bloques de datos (JSON) no cuentan.
 */
export function scriptsAjenos(html, origen) {
  const ajenos = [];
  for (const [, atributos, contenido] of html.matchAll(
    /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi,
  )) {
    const tipo = /\btype\s*=\s*["']?([^"'\s>]+)/i.exec(atributos)?.[1] ?? '';
    if (TIPOS_DE_DATOS.test(tipo)) continue;
    const src = /\bsrc\s*=\s*["']?([^"'\s>]+)/i.exec(atributos)?.[1];
    if (!src) {
      if (contenido.trim()) ajenos.push('script en línea');
      continue;
    }
    const url = new URL(src, origen);
    if (url.origin !== new URL(origen).origin) ajenos.push(url.href);
  }
  return ajenos;
}

/**
 * Filas del contrato. Cada una indica en qué entornos aplica, si solo corre con una opción
 * (`opcion`), y devuelve `null` si pasa o el motivo del fallo.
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
  {
    fila: 13,
    titulo: 'el HTML que recibe un navegador no trae scripts ajenos (la CSP los bloquearía)',
    entornos: ['produccion', 'staging'],
    async probar({ host, fetch }) {
      // 2026-12-11: Cloudflare Web Analytics inyectaba su beacon y rompió el humo bajo la CSP.
      for (const ruta of ['/', '/ingresar']) {
        const respuesta = await fetch(`https://${host}${ruta}`, {
          method: 'GET',
          redirect: 'manual',
          headers: NAVEGADOR,
        });
        const html = await respuesta.text();
        if (respuesta.status !== 200) return `${ruta}: se esperaba 200 y llegó ${respuesta.status}`;
        const ajenos = scriptsAjenos(html, `https://${host}`);
        if (ajenos.length > 0) return `${ruta}: ${ajenos.join(', ')}`;
      }
      return null;
    },
  },
  {
    fila: 9,
    titulo: 'el borde bloquea /metrics (y /api/docs en producción); staging conserva Swagger',
    entornos: ['produccion', 'staging'],
    async probar({ entorno, fetch }) {
      const bloqueadas = entorno === 'produccion' ? ['/metrics', '/api/docs'] : ['/metrics'];
      for (const ruta of bloqueadas) {
        const { respuesta } = await pedir(fetch, `https://${apiDe(entorno)}${ruta}`);
        if (respuesta.status !== 403) return `${ruta}: se esperaba 403 y llegó ${respuesta.status}`;
        // La API pone `x-request-id` en todas sus respuestas; el bloqueo del borde, no.
        if (respuesta.headers.has('x-request-id')) {
          return `${ruta}: el 403 lo dio la API, no el borde (falta la regla bloquear-internos)`;
        }
      }
      if (entorno === 'staging') {
        // R-10: Swagger sigue disponible en staging (SWAGGER_HABILITADO=true).
        const { respuesta } = await pedir(fetch, `https://${apiDe(entorno)}/api/docs`);
        if (respuesta.status === 403) return '/api/docs de staging: lo bloquea el borde (403)';
        if (respuesta.status >= 400) return `/api/docs de staging respondió ${respuesta.status}`;
      }
      return null;
    },
  },
  {
    fila: 10,
    titulo: 'el destino de Railway sin X-Origen-Borde: 403 origen_no_permitido; /health 200',
    entornos: ['produccion', 'staging'],
    async probar({ entorno, directo }) {
      const host = apiDe(entorno);
      const destino = destinoRailway(host);
      const catalogo = await directo({ destino, host, ruta: CATALOGO });
      if (catalogo.status !== 403 || codigoDe(catalogo.cuerpo) !== 'origen_no_permitido') {
        return `${CATALOGO} directo respondió ${catalogo.status} ${codigoDe(catalogo.cuerpo) ?? ''}`.trim();
      }
      const salud = await directo({ destino, host, ruta: '/health' });
      if (salud.status !== 200) return `/health directo respondió ${salud.status}`;
      return null;
    },
  },
  {
    fila: 11,
    titulo: `SSL Labs: A o A+ en ${HOSTS_SSL.join(', ')}`,
    entornos: ['produccion', 'staging'],
    opcion: 'ssllabs',
    async probar({ fetch, dormir, ahora, log }) {
      const motivos = [];
      // Se piden los análisis de uno en uno (pausa de SSL Labs) y luego se esperan juntos.
      const pendientes = [];
      for (const host of HOSTS_SSL) {
        pendientes.push(
          calificarSsl(host, { fetch, dormir, ahora }).then(
            ({ motivo, notas }) => {
              const detalle =
                motivo ??
                `${notas.join(', ')} (${notas.length > 1 ? 'según la IP' : 'todas las IP'})`;
              log(`   ${motivo ? '✗' : '✓'} ${host}: ${detalle}`);
              if (motivo) motivos.push(`${host}: ${motivo}`);
            },
            (error) => motivos.push(`${host}: ${error instanceof Error ? error.message : error}`),
          ),
        );
        await dormir(SSL_PAUSA_ALTA_MS);
      }
      await Promise.all(pendientes);
      return motivos.length === 0 ? null : motivos.join('; ');
    },
  },
  {
    fila: 7,
    titulo: `POST a /auth/login en tandas (máximo ${MAXIMO_LOGIN}, < 10 s): alguna 429 del borde`,
    entornos: ['staging'],
    opcion: 'incluir-limite',
    async probar({ entorno, fetch, ahora, dormir, log }) {
      const url = `https://${apiDe(entorno)}/api/v1/auth/login`;
      // Cuerpo vacío: la API lo rechaza en la validación (sin bcrypt ni cuentas reales). La regla
      // del borde cuenta por ruta, no por resultado.
      const inicio = ahora();
      let primera = null; // { n, ms }: la primera 429 del borde, por orden de envío
      const enviar = async (n) => {
        const enviada = ahora() - inicio;
        const respuesta = await fetch(url, {
          method: 'POST',
          redirect: 'manual',
          headers: { 'Content-Type': 'application/json' },
          body: '{}',
        });
        const r = { n, status: respuesta.status, codigo: codigoDe(await respuesta.text()) };
        if (r.status === 429 && r.codigo === 'limite_borde' && (!primera || n < primera.n)) {
          primera = { n, ms: enviada };
        }
        return r;
      };
      const pendientes = [];
      while (pendientes.length < MAXIMO_LOGIN && !primera) {
        if (ahora() - inicio + PAUSA_TANDA_MS >= LIMITE_RAFAGA_MS) break;
        if (pendientes.length > 0) await dormir(PAUSA_TANDA_MS);
        if (primera) break;
        const base = pendientes.length;
        pendientes.push(...Array.from({ length: TANDA_LOGIN }, (_, i) => enviar(base + i + 1)));
      }
      const respuestas = await Promise.all(pendientes);
      const duracion = ahora() - inicio;
      const delBorde = respuestas.filter((r) => r.status === 429 && r.codigo === 'limite_borde');
      const deLaApi = respuestas.filter((r) => r.status === 429 && r.codigo !== 'limite_borde');
      const resumen = `${respuestas.length} enviadas en ${(duracion / 1000).toFixed(1)} s; 429 del borde: ${delBorde.length}; 429 de la API: ${deLaApi.length}`;
      if (!primera) return `ninguna 429 del borde (code limite_borde): ${resumen}`;
      log(
        `   primera 429 del borde: petición ${primera.n}, enviada a los ${(primera.ms / 1000).toFixed(1)} s · ${resumen}`,
      );
      return null;
    },
  },
];

/** Ejecuta las filas del entorno y devuelve el código de salida. */
export async function ejecutar(
  argumentos,
  {
    fetch = globalThis.fetch,
    log = console.log,
    directo = pedirDirecto,
    dormir = (ms) => new Promise((resolver) => setTimeout(resolver, ms)),
    ahora = Date.now,
  } = {},
) {
  const base = (argumentos.find((a) => a.startsWith('--base=')) ?? '--base=https://impulsov.com')
    .slice('--base='.length)
    .replace(/\/+$/, '');
  const host = new URL(base).hostname;
  const entorno = entornoDe(base);
  const opciones = new Set(argumentos.filter((a) => a.startsWith('--')).map((a) => a.slice(2)));
  if (opciones.has('solo-lectura') && opciones.has('incluir-limite')) {
    log('✗ --solo-lectura no admite --incluir-limite (la fila 7 envía POST).');
    return 1;
  }
  log(`Borde F02 · ${entorno} (${host})`);
  if (opciones.has('incluir-limite') && entorno !== 'staging') {
    log('  · la fila 7 (--incluir-limite) solo se ejecuta contra staging: se omite');
  }

  let fallos = 0;
  const filas = FILAS.filter(
    (f) => f.entornos.includes(entorno) && (!f.opcion || opciones.has(f.opcion)),
  );
  for (const fila of filas) {
    let motivo;
    try {
      motivo = await fila.probar({ host, entorno, fetch, directo, dormir, ahora, log });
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
