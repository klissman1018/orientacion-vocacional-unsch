import type { LoggerOptions } from 'pino';

export const CENSURA = '[oculto]';

/** Cabeceras que nunca se registran (pino `redact`, rutas exactas). */
export const RUTAS_REDACTADAS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["x-api-key"]',
  'res.headers["set-cookie"]',
  'headers.authorization',
  'headers.cookie',
  'headers["set-cookie"]',
];

/**
 * Claves con datos personales o secretos, a cualquier profundidad: `password*` (incluye
 * `passwordTemporal` y `passwordHash`), `*email*` (incluye `emailTutor`), cookies, tokens y
 * las contraseñas del cambio (`actual`, `nueva`). `emailHash` se conserva: no identifica a nadie.
 */
const CLAVE_SENSIBLE =
  /^(password.*|.*email(?!hash$).*|actual|nueva|cookie|set-cookie|authorization|accesstoken|refreshtoken|token)$/i;

const PROFUNDIDAD_MAXIMA = 8;

function esObjetoPlano(valor: unknown): valor is Record<string, unknown> {
  if (valor === null || typeof valor !== 'object') return false;
  const proto = Object.getPrototypeOf(valor) as unknown;
  return proto === Object.prototype || proto === null;
}

/**
 * Copia el objeto reemplazando los valores de las claves sensibles. Solo recorre objetos planos
 * y arreglos (no `IncomingMessage` ni instancias de clases) y tolera referencias circulares.
 */
export function ocultarCamposSensibles<T>(
  valor: T,
  profundidad = 0,
  vistos = new WeakSet<object>(),
): T {
  if (profundidad > PROFUNDIDAD_MAXIMA) return valor;
  if (Array.isArray(valor)) {
    if (vistos.has(valor)) return valor;
    vistos.add(valor);
    return valor.map((v: unknown) => ocultarCamposSensibles(v, profundidad + 1, vistos)) as T;
  }
  if (!esObjetoPlano(valor)) return valor;
  if (vistos.has(valor)) return valor;
  vistos.add(valor);

  const copia: Record<string, unknown> = {};
  for (const [clave, v] of Object.entries(valor)) {
    copia[clave] =
      CLAVE_SENSIBLE.test(clave) && v !== undefined && v !== null
        ? CENSURA
        : ocultarCamposSensibles(v, profundidad + 1, vistos);
  }
  return copia as T;
}

/** Opciones de pino compartidas por la API, el worker y las pruebas. */
export function opcionesPinoBase(nivel: string): LoggerOptions {
  return {
    level: nivel,
    messageKey: 'msg',
    redact: { paths: RUTAS_REDACTADAS, censor: CENSURA },
    formatters: {
      level: (etiqueta) => ({ level: etiqueta }),
      log: (objeto) => ocultarCamposSensibles(objeto),
    },
    timestamp: () => `,"time":"${new Date().toISOString()}"`,
  };
}
