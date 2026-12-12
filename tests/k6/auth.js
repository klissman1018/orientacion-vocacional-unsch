/**
 * Prueba de carga de F01 (T156; SC-009; constitución v1.1.0, principio IV).
 *
 * Flujos por usuario virtual: registro, inicio de sesión, GET /auth/sesion, refresh y
 * PUT /auth/password (más el cierre de sesión), con pausas de 1 s como una persona real.
 *
 * Umbrales:
 *   - p95 < 1000 ms: endpoint:registro, endpoint:login y endpoint:password (bcrypt de costo 12).
 *   - p95 < 500 ms: endpoint:sesion y endpoint:refresh.
 *   - http_req_failed < 1 %.
 *
 * PERFIL `loadtest` DE LA API (obligatorio): NODE_ENV=loadtest y LOGIN_LOCK_DISABLED=true. Con
 * cualquier otro NODE_ENV el bloqueo por intentos sigue activo, y la API se niega a arrancar con
 * LOGIN_LOCK_DISABLED=true en production. Usa una base propia, nunca la de desarrollo ni la de
 * producción (el script crea cuentas `k6-*@prueba.local`).
 *
 * IP simuladas: cada usuario virtual envía su propia X-Forwarded-For (como 500 celulares
 * distintos), para que el rate limiting por IP no confunda a todos con un solo cliente. La API
 * debe confiar en ese salto: TRUST_PROXY_HOPS=1 si k6 llega directo a la API, 2 si pasa por el
 * nginx del perfil "replicas". Con XFF=false no se envía (detrás de un proxy real, como Cloudflare,
 * que sobrescribe la cabecera; en ese caso usa varias máquinas de carga o sube los límites).
 *
 * Parámetros (-e): BASE_URL (http://localhost:3000), MAX_VUS (500), RAMPA (2m), MESETA (3m),
 * BAJADA (30s), ORIGEN (http://localhost:5173, debe estar en CORS_ORIGINS), XFF (true).
 * CABECERA_CARGA (variable de entorno, opcional): valor de la cabecera `x-prueba-carga` que la
 * regla temporal de Cloudflare exceptúa del límite del borde en staging (carga.yml, F02 R-12).
 * Detrás de Cloudflare, XFF=true sigue sirviendo: Cloudflare añade su IP al final y la API, en el
 * perfil loadtest, toma la primera.
 *
 *   k6 run tests/k6/auth.js -e BASE_URL=http://localhost:3000
 *   docker run --rm -i -v "$PWD/tests/k6:/scripts" grafana/k6:1.3.0 run /scripts/auth.js \
 *     -e BASE_URL=http://host.docker.internal:3000 -e MAX_VUS=50
 *
 * Instrucciones completas: specs/001-auth-roles-consent/quickstart.md §4.
 */
import { check, fail, sleep } from 'k6';
import http from 'k6/http';
import exec from 'k6/execution';
import { Counter } from 'k6/metrics';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';
const API = `${BASE_URL}/api/v1`;
const MAX_VUS = Number(__ENV.MAX_VUS || 500);
const ORIGEN = __ENV.ORIGEN || 'http://localhost:5173';
const XFF = (__ENV.XFF || 'true') !== 'false';
const CABECERA_CARGA = __ENV.CABECERA_CARGA || '';
const PASSWORDS = ['clave1234', 'clave5678'];
const LOTE_SETUP = 25;

export const options = {
  scenarios: {
    auth: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: __ENV.RAMPA || '2m', target: MAX_VUS },
        { duration: __ENV.MESETA || '3m', target: MAX_VUS },
        { duration: __ENV.BAJADA || '30s', target: 0 },
      ],
      gracefulRampDown: '30s',
    },
  },
  setupTimeout: '10m',
  thresholds: {
    'http_req_duration{endpoint:registro}': ['p(95)<1000'],
    'http_req_duration{endpoint:login}': ['p(95)<1000'],
    'http_req_duration{endpoint:password}': ['p(95)<1000'],
    'http_req_duration{endpoint:sesion}': ['p(95)<500'],
    'http_req_duration{endpoint:refresh}': ['p(95)<500'],
    http_req_failed: ['rate<0.01'],
    checks: ['rate>0.99'],
  },
  summaryTrendStats: ['avg', 'med', 'p(90)', 'p(95)', 'max'],
};

// Diagnóstico de fallos (T102): cuántas respuestas inesperadas hay y de dónde vienen. Las de la
// API llevan X-Request-Id; las que corta el borde (Cloudflare, p. ej. el 429 de limite-auth), no.
const fallos = new Counter('fallos');
const FALLOS_POR_TIPO = 3;
const fallosVistos = {};

/** Registra (y muestra unas pocas veces por VU) una respuesta inesperada, sin datos personales. */
function registrarFallo(res, endpoint) {
  const origen = res.headers['X-Request-Id'] ? 'api' : 'borde';
  fallos.add(1, { endpoint, status: String(res.status), origen });
  const clave = `${endpoint}-${res.status}-${origen}`;
  fallosVistos[clave] = (fallosVistos[clave] || 0) + 1;
  if (fallosVistos[clave] > FALLOS_POR_TIPO) return;
  let codigo = '-';
  try {
    codigo = res.json('codigo') || res.json('code') || '-';
  } catch {
    // Cuerpo que no es JSON (página de error del borde).
  }
  console.warn(
    `[fallo] endpoint=${endpoint} status=${res.status} origen=${origen} codigo=${codigo}`,
  );
}

/** `check` que, si falla, registra el fallo con su origen. */
function comprobar(res, endpoint, nombre, esperado) {
  const bien = check(res, { [nombre]: (r) => r.status === esperado });
  if (!bien) registrarFallo(res, endpoint);
  return bien;
}

/** IP distinta por cliente simulado: 10.x.y.z a partir de un número. */
function ip(n) {
  return `10.${(n >> 16) & 255}.${(n >> 8) & 255}.${n & 255}`;
}

function cabeceras(n, extra = {}) {
  const base = { 'Content-Type': 'application/json', ...extra };
  if (XFF) base['X-Forwarded-For'] = ip(n);
  if (CABECERA_CARGA) base['x-prueba-carga'] = CABECERA_CARGA;
  return base;
}

function cuerpoRegistro(email, password, versiones) {
  return JSON.stringify({
    rol: 'postulante',
    email,
    password,
    anioNacimiento: new Date().getFullYear() - 18,
    consentimientos: versiones,
  });
}

/** Crea una cuenta por usuario virtual, en lotes paralelos (cada una desde su propia IP). */
export function setup() {
  const vigentes = http.get(`${API}/documentos-legales/vigentes`, {
    headers: cabeceras(200 * 65536 + MAX_VUS),
    tags: { endpoint: 'setup' },
  });
  if (vigentes.status !== 200)
    fail(`No se pudieron leer los documentos vigentes: ${vigentes.status}`);
  const { terminos, privacidad } = vigentes.json();
  const versiones = { terminosVersion: terminos.version, privacidadVersion: privacidad.version };
  const corrida = Date.now();

  const usuarios = [];
  for (let inicio = 0; inicio < MAX_VUS; inicio += LOTE_SETUP) {
    const lote = [];
    for (let i = inicio; i < Math.min(inicio + LOTE_SETUP, MAX_VUS); i += 1) {
      const email = `k6-${corrida}-${i}@prueba.local`;
      usuarios.push(email);
      lote.push({
        method: 'POST',
        url: `${API}/auth/registro`,
        body: cuerpoRegistro(email, PASSWORDS[0], versiones),
        // IP distinta de las de los usuarios virtuales (rango 10.200.x.x).
        params: { headers: cabeceras(200 * 65536 + i), tags: { endpoint: 'setup' } },
      });
    }
    for (const res of http.batch(lote)) {
      if (res.status !== 201) fail(`Registro en setup: ${res.status} ${res.body}`);
    }
  }
  return { usuarios, versiones, corrida };
}

// Estado de cada usuario virtual entre iteraciones (cada VU tiene su propia copia).
let passwordActual = 0;

export default function (datos) {
  const vu = exec.vu.idInTest;
  const iteracion = exec.vu.iterationInScenario;
  const email = datos.usuarios[(vu - 1) % datos.usuarios.length];
  const h = cabeceras(vu);

  // 1. Inicio de sesión (la cookie `rt` queda en el cookie jar del VU).
  const login = http.post(
    `${API}/auth/login`,
    JSON.stringify({ email, password: PASSWORDS[passwordActual] }),
    { headers: h, tags: { endpoint: 'login' } },
  );
  if (!comprobar(login, 'login', 'login 200', 200)) {
    sleep(1);
    return;
  }
  let token = login.json('accessToken');
  sleep(1);

  // 2. Navegación: datos de la sesión.
  for (let i = 0; i < 2; i += 1) {
    const sesion = http.get(`${API}/auth/sesion`, {
      headers: { ...h, Authorization: `Bearer ${token}` },
      tags: { endpoint: 'sesion' },
    });
    comprobar(sesion, 'sesion', 'sesion 200', 200);
    sleep(1);
  }

  // 3. Renovación silenciosa con la cookie del refresh.
  const refresh = http.post(`${API}/auth/refresh`, null, {
    headers: { ...h, Origin: ORIGEN },
    tags: { endpoint: 'refresh' },
  });
  if (comprobar(refresh, 'refresh', 'refresh 200', 200)) token = refresh.json('accessToken');
  sleep(1);

  // 4. Una de cada 3 iteraciones cambia la contraseña (y alterna entre dos).
  if (iteracion % 3 === 2) {
    const nueva = 1 - passwordActual;
    const cambio = http.put(
      `${API}/auth/password`,
      JSON.stringify({ actual: PASSWORDS[passwordActual], nueva: PASSWORDS[nueva] }),
      { headers: { ...h, Authorization: `Bearer ${token}` }, tags: { endpoint: 'password' } },
    );
    if (comprobar(cambio, 'password', 'password 204', 204)) passwordActual = nueva;
    sleep(1);
  }

  // 5. Una de cada 4 iteraciones, alguien nuevo se registra desde ese celular.
  if (iteracion % 4 === 1) {
    const registro = http.post(
      `${API}/auth/registro`,
      cuerpoRegistro(
        `k6-${datos.corrida}-vu${vu}-it${iteracion}@prueba.local`,
        PASSWORDS[0],
        datos.versiones,
      ),
      { headers: h, tags: { endpoint: 'registro' } },
    );
    comprobar(registro, 'registro', 'registro 201', 201);
    sleep(1);
  }

  // 6. Cierre de sesión.
  const logout = http.post(`${API}/auth/logout`, null, {
    headers: { ...h, Origin: ORIGEN, Authorization: `Bearer ${token}` },
    tags: { endpoint: 'logout' },
  });
  comprobar(logout, 'logout', 'logout 204', 204);
  sleep(1);
}
