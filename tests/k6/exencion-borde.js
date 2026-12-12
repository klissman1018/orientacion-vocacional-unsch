/**
 * Comprobación previa de la prueba de carga (T102): la regla temporal `prueba-carga` exceptúa de
 * verdad el límite del borde `limite-auth` (50 peticiones cada 10 s por IP).
 *
 * Envía PETICIONES (80) a POST /auth/login en unos segundos, con la cabecera `x-prueba-carga` y
 * un cuerpo vacío. La API responde 400 de validación, sin bcrypt ni cuentas. Cada petición lleva
 * su propia X-Forwarded-For para no tocar los límites de la API. Si alguna respuesta no viene de
 * la API (sin X-Request-Id: la cortó el borde), la exención no funciona y carga.yml se detiene
 * antes de lanzar 500 usuarios.
 *
 * Parámetros: BASE_URL (-e) y la variable de entorno CABECERA_CARGA.
 */
import { check } from 'k6';
import http from 'k6/http';
import exec from 'k6/execution';

const BASE_URL = __ENV.BASE_URL || 'https://api-staging.impulsov.com';
const PETICIONES = Number(__ENV.PETICIONES || 80);

export const options = {
  scenarios: {
    rafaga: { executor: 'shared-iterations', vus: 10, iterations: PETICIONES, maxDuration: '1m' },
  },
  thresholds: { checks: ['rate==1'] },
};

export default function () {
  const n = exec.scenario.iterationInTest;
  const res = http.post(`${BASE_URL}/api/v1/auth/login`, '{}', {
    headers: {
      'Content-Type': 'application/json',
      'X-Forwarded-For': `10.202.${(n >> 8) & 255}.${n & 255}`,
      'x-prueba-carga': __ENV.CABECERA_CARGA || '',
    },
    tags: { endpoint: 'exencion' },
  });
  const deLaApi = Boolean(res.headers['X-Request-Id']);
  if (!deLaApi) console.warn(`[exencion] el borde respondió ${res.status} (petición ${n})`);
  check(res, {
    'la responde la API (el borde no la corta)': () => deLaApi,
    'no es 429': (r) => r.status !== 429,
  });
}
