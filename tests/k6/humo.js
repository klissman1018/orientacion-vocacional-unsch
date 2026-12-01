/**
 * Prueba de humo de F02 (T043; research R-09; contracts/pipeline-despliegue.md).
 *
 * Un usuario virtual; cualquier `check` fallido hace fallar la ejecución (umbral checks==1.0).
 *
 * Modos (-e MODO=…):
 *   - `completo` (staging): /health, catálogo, documentos legales, registro de
 *     `smoke-<sha>-<n>@prueba.local`, sesión, logout, login (FR-014), sesión, refresh con Origin,
 *     solicitud de eliminación (la cuenta se anonimiza a los 7 días) y, con el token restringido
 *     de la cuenta pendiente, logout.
 *   - `lectura` (producción, por defecto): solo /health y los GET públicos. Nunca escribe.
 *
 * Parámetros (-e):
 *   BASE_API        https://api-staging.impulsov.com (obligatorio, sin /api/v1)
 *   MODO            lectura | completo (lectura)
 *   ORIGEN          frontend permitido por CORS; por defecto se deduce de BASE_API
 *                   (api-staging.X → staging.X, api.X → X)
 *   SHA             versión desplegada, para el correo de la cuenta de humo (local)
 *   DURACION        repite el flujo en bucle durante ese tiempo (por ejemplo, 3m, para §5)
 *   HUMO_FORZAR_FALLO=1  añade un check que falla (prueba de la reversión, quickstart §3 fila 6)
 *   CABECERA_HUMO   valor de la cabecera `x-humo`, por si Cloudflare desafía a los runners
 *
 * Nunca imprime cuerpos de respuesta ni tokens: solo nombres de checks y métricas.
 *
 *   k6 run tests/k6/humo.js -e BASE_API=https://api-staging.impulsov.com -e MODO=completo
 *   k6 run tests/k6/humo.js -e BASE_API=https://api.impulsov.com -e MODO=lectura -e DURACION=3m
 */
import { check, fail, sleep } from 'k6';
import http from 'k6/http';
import exec from 'k6/execution';

const BASE_API = (__ENV.BASE_API || '').replace(/\/+$/, '');
const MODO = __ENV.MODO || 'lectura';
const SHA = (__ENV.SHA || 'local').slice(0, 12);
const DURACION = __ENV.DURACION || '';
const FORZAR_FALLO = __ENV.HUMO_FORZAR_FALLO === '1';
const API = `${BASE_API}/api/v1`;

if (!/^https?:\/\/[^/]+$/.test(BASE_API)) {
  throw new Error('BASE_API debe ser el origen de la API, por ejemplo https://api.impulsov.com');
}
if (MODO !== 'lectura' && MODO !== 'completo') {
  throw new Error('MODO debe ser "lectura" o "completo"');
}

/** Frontend del mismo entorno: `api-staging.X` → `staging.X`; `api.X` → `X`. */
export function origenDeApi(baseApi) {
  return baseApi.replace('://api-staging.', '://staging.').replace('://api.', '://');
}
const ORIGEN = __ENV.ORIGEN || origenDeApi(BASE_API);

const escenario = DURACION
  ? { executor: 'constant-vus', vus: 1, duration: DURACION }
  : { executor: 'per-vu-iterations', vus: 1, iterations: 1 };

export const options = {
  scenarios: { humo: escenario },
  thresholds: { checks: ['rate==1.0'] },
  summaryTrendStats: ['avg', 'med', 'p(95)', 'max'],
};

const CORRIDA = Date.now();

function cabeceras(extra = {}) {
  const h = { 'Content-Type': 'application/json', ...extra };
  if (__ENV.CABECERA_HUMO) h['x-humo'] = __ENV.CABECERA_HUMO;
  return h;
}

/** JSON de la respuesta o `undefined` (sin lanzar ni imprimir el cuerpo). */
function json(res, ruta) {
  try {
    return res.json(ruta);
  } catch {
    return undefined;
  }
}

function lecturas() {
  const salud = http.get(`${BASE_API}/health`, {
    headers: cabeceras({ 'Cache-Control': 'no-cache' }),
    tags: { paso: 'health' },
  });
  check(salud, {
    'health 200': (r) => r.status === 200,
    'health database up': (r) => json(r, 'info.database.status') === 'up',
    'health redis up': (r) => json(r, 'info.redis.status') === 'up',
  });

  const catalogo = http.get(`${API}/carreras/opciones`, {
    headers: cabeceras(),
    tags: { paso: 'catalogo' },
  });
  check(catalogo, { 'catalogo 200': (r) => r.status === 200 });

  const legales = http.get(`${API}/documentos-legales/vigentes`, {
    headers: cabeceras(),
    tags: { paso: 'legales' },
  });
  check(legales, {
    'legales 200': (r) => r.status === 200,
    'legales con versiones': (r) =>
      Boolean(json(r, 'terminos.version')) && Boolean(json(r, 'privacidad.version')),
  });
  return legales;
}

function flujoCompleto(legales) {
  const versiones = {
    terminosVersion: json(legales, 'terminos.version'),
    privacidadVersion: json(legales, 'privacidad.version'),
  };
  if (!versiones.terminosVersion || !versiones.privacidadVersion) {
    fail('Sin versiones vigentes de los documentos legales');
  }
  const email = `smoke-${SHA}-${CORRIDA}${exec.scenario.iterationInTest}@prueba.local`;
  const password = `Humo-${CORRIDA}-${Math.floor(Math.random() * 1e9)}`;
  const conOrigen = (token) =>
    cabeceras({ Origin: ORIGEN, ...(token ? { Authorization: `Bearer ${token}` } : {}) });

  // 1. Registro: deja la sesión iniciada (cookie `rt` en el cookie jar).
  const registro = http.post(
    `${API}/auth/registro`,
    JSON.stringify({
      rol: 'postulante',
      email,
      password,
      anioNacimiento: new Date().getFullYear() - 18,
      consentimientos: versiones,
    }),
    { headers: cabeceras(), tags: { paso: 'registro' } },
  );
  if (!check(registro, { 'registro 201': (r) => r.status === 201 })) return;
  let token = json(registro, 'accessToken');

  const sesion1 = http.get(`${API}/auth/sesion`, {
    headers: cabeceras({ Authorization: `Bearer ${token}` }),
    tags: { paso: 'sesion' },
  });
  check(sesion1, { 'sesion tras registro 200': (r) => r.status === 200 });

  const salida1 = http.post(`${API}/auth/logout`, null, {
    headers: conOrigen(token),
    tags: { paso: 'logout' },
  });
  check(salida1, { 'logout 204': (r) => r.status === 204 });

  // 2. Inicio de sesión (FR-014) y renovación con la cookie.
  const login = http.post(`${API}/auth/login`, JSON.stringify({ email, password }), {
    headers: cabeceras(),
    tags: { paso: 'login' },
  });
  if (!check(login, { 'login 200': (r) => r.status === 200 })) return;
  token = json(login, 'accessToken');

  const sesion2 = http.get(`${API}/auth/sesion`, {
    headers: cabeceras({ Authorization: `Bearer ${token}` }),
    tags: { paso: 'sesion' },
  });
  check(sesion2, { 'sesion tras login 200': (r) => r.status === 200 });

  const refresh = http.post(`${API}/auth/refresh`, null, {
    headers: conOrigen(),
    tags: { paso: 'refresh' },
  });
  if (check(refresh, { 'refresh 200': (r) => r.status === 200 })) {
    token = json(refresh, 'accessToken');
  }

  // 3. Eliminación de la cuenta de humo: queda pendiente y se anonimiza a los 7 días.
  const eliminacion = http.post(`${API}/cuenta/eliminacion`, JSON.stringify({ password }), {
    headers: cabeceras({ Authorization: `Bearer ${token}` }),
    tags: { paso: 'eliminacion' },
  });
  check(eliminacion, { 'eliminacion 202': (r) => r.status === 202 });

  // 4. Las sesiones se cerraron: el login da el token restringido, y con él se sale.
  const loginPendiente = http.post(`${API}/auth/login`, JSON.stringify({ email, password }), {
    headers: cabeceras(),
    tags: { paso: 'login' },
  });
  check(loginPendiente, {
    'login pendiente 200': (r) => r.status === 200,
    'cuenta pendiente de eliminacion': (r) => Boolean(json(r, 'usuario.eliminacion')),
  });
  const salida2 = http.post(`${API}/auth/logout`, null, {
    headers: conOrigen(json(loginPendiente, 'accessToken')),
    tags: { paso: 'logout' },
  });
  check(salida2, { 'logout final 204': (r) => r.status === 204 });
}

export default function () {
  const legales = lecturas();
  if (MODO === 'completo') flujoCompleto(legales);
  if (FORZAR_FALLO) check(null, { 'HUMO_FORZAR_FALLO activo': () => false });
  if (DURACION) sleep(1);
}
