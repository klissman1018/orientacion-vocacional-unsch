/**
 * Comprobaciones previas de la prueba de carga (T102), antes de lanzar cientos de usuarios:
 *
 * 1. `rafaga` — el borde no corta: PETICIONES (80) a POST /auth/login en unos segundos, cada una
 *    con su propia X-Forwarded-For y la cabecera `x-prueba-carga`. Todas deben llegar a la API
 *    (traen X-Request-Id) y ninguna debe ser 429: la regla temporal exceptúa `limite-auth`.
 * 2. `misma_ip` — la API cuenta por la IP simulada: 25 inicios de sesión con la MISMA
 *    X-Forwarded-For deben provocar al menos un 429 de la API (límite `login`, 20/min). Si la API
 *    contara por otra IP (la del proxy), esas 25 se repartirían como las 80 de la ráfaga y no
 *    llegarían al límite. Usa una IP simulada propia (10.203.0.1), que no usa ningún usuario.
 *
 * Cuerpo vacío: la API responde 400 de validación (sin bcrypt ni cuentas), pero el limitador,
 * que es un guard, cuenta la petición antes.
 *
 * Parámetros: BASE_URL (-e) y la variable de entorno CABECERA_CARGA.
 */
import { check } from 'k6';
import http from 'k6/http';
import exec from 'k6/execution';
import { Counter } from 'k6/metrics';

const BASE_URL = __ENV.BASE_URL || 'https://api-staging.impulsov.com';
const PETICIONES = Number(__ENV.PETICIONES || 80);
const MISMA_IP = 25;

const limitadasMismaIp = new Counter('limitadas_misma_ip');

export const options = {
  scenarios: {
    rafaga: {
      executor: 'shared-iterations',
      exec: 'rafaga',
      vus: 10,
      iterations: PETICIONES,
      maxDuration: '1m',
    },
    misma_ip: {
      executor: 'shared-iterations',
      exec: 'mismaIp',
      vus: 5,
      iterations: MISMA_IP,
      maxDuration: '1m',
      startTime: '5s',
    },
  },
  thresholds: {
    'checks{scenario:rafaga}': ['rate==1'],
    limitadas_misma_ip: ['count>0'],
  },
};

function login(ip) {
  return http.post(`${BASE_URL}/api/v1/auth/login`, '{}', {
    headers: {
      'Content-Type': 'application/json',
      'X-Forwarded-For': ip,
      'x-ip-simulada': ip,
      'x-prueba-carga': __ENV.CABECERA_CARGA || '',
    },
    tags: { endpoint: 'exencion' },
  });
}

export function rafaga() {
  const n = exec.scenario.iterationInTest;
  const res = login(`10.202.${(n >> 8) & 255}.${n & 255}`);
  const deLaApi = Boolean(res.headers['X-Request-Id']);
  if (!deLaApi) console.warn(`[exencion] el borde respondió ${res.status} (petición ${n})`);
  check(res, {
    'la responde la API (el borde no la corta)': () => deLaApi,
    'no es 429': (r) => r.status !== 429,
  });
}

export function mismaIp() {
  const res = login('10.203.0.1');
  if (res.status === 429 && res.headers['X-Request-Id']) limitadasMismaIp.add(1);
}
