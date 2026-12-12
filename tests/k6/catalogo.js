/**
 * Catálogo público con y sin la caché del borde (F02 T099; FR-041; docs/02 §7).
 *
 * Dos escenarios seguidos, con la misma tasa de peticiones:
 *   - `con_cache`: GET a /carreras/opciones y /documentos-legales/vigentes como un visitante
 *     anónimo. La regla `cache-publico-api` de Cloudflare los sirve desde el borde
 *     (`cf-cache-status: HIT` tras la primera petición).
 *   - `sin_cache`: las mismas rutas con `Cache-Control: no-cache` y una cabecera Authorization
 *     ficticia. Las rutas son públicas (la API la ignora), pero la regla `sin-cache-api` deja
 *     pasar a la API toda petición con Authorization: mide el origen sin la caché del borde.
 *
 * Umbrales: p95 < 500 ms en los dos (constitución, principio IV) y http_req_failed < 1 %.
 * La métrica `cache_hit` (proporción de HIT en `con_cache`) se informa, sin umbral.
 *
 * Parámetros (-e): BASE_URL (https://api-staging.impulsov.com), TASA (50 peticiones/s por
 * escenario), DURACION (1m), XFF (true: IP simulada por petición, como auth.js).
 * Variable de entorno opcional CABECERA_CARGA (cabecera `x-prueba-carga`).
 *
 *   docker run --rm -v "$PWD/tests/k6:/scripts:ro" grafana/k6:1.3.0 run /scripts/catalogo.js \
 *     -e BASE_URL=https://api-staging.impulsov.com -e TASA=20 -e DURACION=30s
 */
import { check } from 'k6';
import http from 'k6/http';
import { Rate } from 'k6/metrics';

const BASE_URL = __ENV.BASE_URL || 'https://api-staging.impulsov.com';
const API = `${BASE_URL}/api/v1`;
const TASA = Number(__ENV.TASA || 50);
const DURACION = __ENV.DURACION || '1m';
const XFF = (__ENV.XFF || 'true') !== 'false';
const CABECERA_CARGA = __ENV.CABECERA_CARGA || '';

const RUTAS = ['/carreras/opciones', '/documentos-legales/vigentes'];

const cacheHit = new Rate('cache_hit');

/** Duración en segundos de un valor como "1m", "45s" o "1m30s". */
function segundos(texto) {
  let total = 0;
  for (const [, n, u] of texto.matchAll(/(\d+)([hms])/g)) {
    total += Number(n) * { h: 3600, m: 60, s: 1 }[u];
  }
  return total;
}

const escenario = (nombre, inicio) => ({
  executor: 'constant-arrival-rate',
  exec: nombre,
  rate: TASA,
  timeUnit: '1s',
  duration: DURACION,
  startTime: `${inicio}s`,
  preAllocatedVUs: Math.max(20, TASA),
  maxVUs: Math.max(100, TASA * 4),
  tags: { cache: nombre === 'conCache' ? 'si' : 'no' },
});

export const options = {
  scenarios: {
    con_cache: escenario('conCache', 0),
    sin_cache: escenario('sinCache', segundos(DURACION) + 10),
  },
  thresholds: {
    'http_req_duration{cache:si}': ['p(95)<500'],
    'http_req_duration{cache:no}': ['p(95)<500'],
    http_req_failed: ['rate<0.01'],
    checks: ['rate>0.99'],
  },
  summaryTrendStats: ['avg', 'med', 'p(90)', 'p(95)', 'max'],
};

function cabeceras(extra = {}) {
  const h = { ...extra };
  if (XFF) {
    const n = Math.floor(Math.random() * 65536);
    h['X-Forwarded-For'] = `10.201.${(n >> 8) & 255}.${n & 255}`;
    h['x-ip-simulada'] = h['X-Forwarded-For'];
  }
  if (CABECERA_CARGA) h['x-prueba-carga'] = CABECERA_CARGA;
  return h;
}

function pedir(extra) {
  const ruta = RUTAS[Math.floor(Math.random() * RUTAS.length)];
  return http.get(`${API}${ruta}`, {
    headers: cabeceras(extra),
    tags: { endpoint: ruta === RUTAS[0] ? 'catalogo' : 'legales' },
  });
}

export function conCache() {
  const r = pedir({});
  check(r, { 'catalogo 200': (x) => x.status === 200 });
  cacheHit.add(r.headers['Cf-Cache-Status'] === 'HIT');
}

export function sinCache() {
  const r = pedir({ 'Cache-Control': 'no-cache', Authorization: 'Bearer prueba-carga-sin-cache' });
  check(r, {
    'catalogo 200': (x) => x.status === 200,
    'sin caché del borde': (x) => x.headers['Cf-Cache-Status'] !== 'HIT',
  });
}
