/**
 * Prueba de carga de F01 (T156; SC-009; constitución v1.1.0, principio IV).
 *
 * Cada iteración es una VISITA de un estudiante: inicia sesión, navega (GET /auth/sesion) con
 * pausas de lectura, renueva la sesión, a veces cambia la contraseña o alguien se registra desde
 * ese celular, y cierra sesión; luego pasa un rato antes de volver. Ritmo por defecto: una visita
 * cada ~45–50 s, es decir, ~1,3 inicios de sesión por minuto por usuario virtual.
 *
 * Ritmo (T102, 2026-12-12): la versión anterior repetía todo el ciclo cada ~6,6 s con pausas de
 * 1 s (≈ 9 inicios de sesión por minuto por usuario, irreal) y, si un login fallaba, reintentaba
 * cada segundo (60/min). Eso choca con el límite `login` de la API (20/min por IP) y, una vez
 * bloqueado, el usuario no salía nunca del bloqueo. Ahora, ante un 429 se espera lo que indica
 * `Retry-After` (como haría una persona a la que se lo piden), con un tope de 60 s.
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
 * IP simuladas: cada usuario virtual envía su propia IP (como 500 celulares distintos) en
 * `x-ip-simulada` y en X-Forwarded-For, para que los límites por IP no confundan a todos con un
 * solo cliente. Con NODE_ENV=loadtest la API usa `x-ip-simulada` (ningún proxy la toca) y, si no
 * viene, la primera X-Forwarded-For. Con XFF=false no se envía ninguna.
 *
 * Parámetros (-e): BASE_URL (http://localhost:3000), MAX_VUS (500), RAMPA (2m), MESETA (3m),
 * BAJADA (30s), ORIGEN (http://localhost:5173, debe estar en CORS_ORIGINS), XFF (true),
 * PENSAR (3-8: segundos de lectura entre pantallas), NAVEGACIONES (5: pantallas por visita),
 * ENTRE_VISITAS (10-20: segundos hasta la siguiente visita).
 *
 * Diagnóstico: `login_restantes` (Trend) es la cabecera X-RateLimit-Remaining-login de cada login
 * bueno. Con una IP simulada por usuario y este ritmo, nunca baja de ~17; el umbral `min>=10`
 * falla si la API estuviera contando varias IP simuladas como una sola.
 * CABECERA_CARGA (variable de entorno, opcional): valor de la cabecera `x-prueba-carga` que la
 * regla temporal de Cloudflare exceptúa del límite del borde en staging (carga.yml, F02 R-12).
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
import { Counter, Trend } from 'k6/metrics';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';
const API = `${BASE_URL}/api/v1`;
const MAX_VUS = Number(__ENV.MAX_VUS || 500);
const ORIGEN = __ENV.ORIGEN || 'http://localhost:5173';
const XFF = (__ENV.XFF || 'true') !== 'false';
const CABECERA_CARGA = __ENV.CABECERA_CARGA || '';
const PASSWORDS = ['clave1234', 'clave5678'];

/** Intervalo "a-b" en segundos (por ejemplo, "3-8"). */
function intervalo(texto, porDefecto) {
  const m = /^(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)$/.exec(texto || porDefecto);
  if (!m || Number(m[1]) > Number(m[2])) throw new Error(`Intervalo no válido: ${texto}`);
  return [Number(m[1]), Number(m[2])];
}
const PENSAR = intervalo(__ENV.PENSAR, '3-8');
const ENTRE_VISITAS = intervalo(__ENV.ENTRE_VISITAS, '10-20');
const NAVEGACIONES = Number(__ENV.NAVEGACIONES || 5);
const ESPERA_MAX_429 = 60;

/** Pausa aleatoria dentro de un intervalo [min, max] en segundos. */
function pausa([min, max]) {
  sleep(min + Math.random() * (max - min));
}

/** Cabecera de respuesta sin importar mayúsculas (k6 normaliza los nombres). */
function cabecera(res, nombre) {
  const buscado = nombre.toLowerCase();
  for (const [clave, valor] of Object.entries(res.headers)) {
    if (clave.toLowerCase() === buscado) return valor;
  }
  return undefined;
}

const loginRestantes = new Trend('login_restantes');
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
      gracefulRampDown: '60s',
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
    login_restantes: ['min>=10'],
  },
  summaryTrendStats: ['min', 'avg', 'med', 'p(90)', 'p(95)', 'max'],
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
  if (XFF) {
    base['X-Forwarded-For'] = ip(n);
    base['x-ip-simulada'] = ip(n);
  }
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
  const visita = exec.vu.iterationInScenario;
  const email = datos.usuarios[(vu - 1) % datos.usuarios.length];
  const h = cabeceras(vu);

  // 1. Inicio de sesión (la cookie `rt` queda en el cookie jar del VU).
  const login = http.post(
    `${API}/auth/login`,
    JSON.stringify({ email, password: PASSWORDS[passwordActual] }),
    { headers: h, tags: { endpoint: 'login' } },
  );
  if (!comprobar(login, 'login', 'login 200', 200)) {
    // Una persona espera lo que se le pide antes de volver a intentarlo.
    const espera = Number(cabecera(login, 'Retry-After-login') || cabecera(login, 'Retry-After'));
    sleep(login.status === 429 && espera > 0 ? Math.min(espera, ESPERA_MAX_429) : 5);
    return;
  }
  const restantes = Number(cabecera(login, 'X-RateLimit-Remaining-login'));
  if (Number.isFinite(restantes)) loginRestantes.add(restantes);
  let token = login.json('accessToken');
  pausa(PENSAR);

  // 2. Navegación: varias pantallas con su tiempo de lectura; a mitad, renovación silenciosa
  //    con la cookie del refresh (como cuando vence el access token).
  for (let i = 0; i < NAVEGACIONES; i += 1) {
    const sesion = http.get(`${API}/auth/sesion`, {
      headers: { ...h, Authorization: `Bearer ${token}` },
      tags: { endpoint: 'sesion' },
    });
    comprobar(sesion, 'sesion', 'sesion 200', 200);
    pausa(PENSAR);

    if (i === Math.floor(NAVEGACIONES / 2)) {
      const refresh = http.post(`${API}/auth/refresh`, null, {
        headers: { ...h, Origin: ORIGEN },
        tags: { endpoint: 'refresh' },
      });
      if (comprobar(refresh, 'refresh', 'refresh 200', 200)) token = refresh.json('accessToken');
    }
  }

  // 3. Una de cada 3 visitas cambia la contraseña (y alterna entre dos).
  if (visita % 3 === 2) {
    const nueva = 1 - passwordActual;
    const cambio = http.put(
      `${API}/auth/password`,
      JSON.stringify({ actual: PASSWORDS[passwordActual], nueva: PASSWORDS[nueva] }),
      { headers: { ...h, Authorization: `Bearer ${token}` }, tags: { endpoint: 'password' } },
    );
    if (comprobar(cambio, 'password', 'password 204', 204)) passwordActual = nueva;
    pausa(PENSAR);
  }

  // 4. Una de cada 4 visitas, alguien nuevo se registra desde ese celular.
  if (visita % 4 === 1) {
    const registro = http.post(
      `${API}/auth/registro`,
      cuerpoRegistro(
        `k6-${datos.corrida}-vu${vu}-it${visita}@prueba.local`,
        PASSWORDS[0],
        datos.versiones,
      ),
      { headers: h, tags: { endpoint: 'registro' } },
    );
    comprobar(registro, 'registro', 'registro 201', 201);
    pausa(PENSAR);
  }

  // 5. Cierre de sesión y tiempo hasta la siguiente visita.
  const logout = http.post(`${API}/auth/logout`, null, {
    headers: { ...h, Origin: ORIGEN, Authorization: `Bearer ${token}` },
    tags: { endpoint: 'logout' },
  });
  comprobar(logout, 'logout', 'logout 204', 204);
  pausa(ENTRE_VISITAS);
}
