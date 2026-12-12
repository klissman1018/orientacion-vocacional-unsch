/**
 * Reglas de `scripts/limpiar-usuarios-prueba.ts` (T097/T098): qué cuentas se borran y dónde se
 * permite ejecutarlo. Las cuentas de prueba son siempre `*@prueba.local`; con `--patron` se
 * acotan a las que empiezan por ese prefijo (`k6-` de la prueba de carga, `aula-` del aula
 * simulada de T069).
 */
export const DOMINIO_PRUEBA = '@prueba.local';

export interface FiltroCorreo {
  startsWith?: string;
  endsWith: string;
}

/** Filtro de Prisma para `usuario.email`. El prefijo solo admite [a-z0-9-] y debe acabar en `-`. */
export function filtroCorreos(patron?: string): FiltroCorreo {
  if (patron === undefined) return { endsWith: DOMINIO_PRUEBA };
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*-$/.test(patron)) {
    throw new Error(`Patrón no válido: "${patron}". Usa un prefijo como k6- o aula-.`);
  }
  return { startsWith: patron, endsWith: DOMINIO_PRUEBA };
}

const HOSTS_LOCALES = new Set(['localhost', '127.0.0.1', '[::1]', '::1', 'host.docker.internal']);

function hostDeLaBase(url: string | undefined): string | undefined {
  if (!url) return undefined;
  try {
    return new URL(url).hostname;
  } catch {
    return undefined;
  }
}

/**
 * Se niega fuera de staging o de una base local:
 * - nunca con `SENTRY_ENVIRONMENT=produccion` ni en el entorno `production` de Railway;
 * - en Railway, solo en el entorno `staging` (allí `NODE_ENV` es `production`);
 * - fuera de Railway, solo con una base local y `NODE_ENV` distinto de `production`.
 * Devuelve el nombre del entorno para el log.
 */
export function comprobarEntornoLimpieza(env: NodeJS.ProcessEnv): 'staging' | 'local' {
  const railway = env.RAILWAY_ENVIRONMENT_NAME;
  if (env.SENTRY_ENVIRONMENT === 'produccion' || railway === 'production') {
    throw new Error('No se usa en producción.');
  }
  if (railway !== undefined) {
    if (railway === 'staging') return 'staging';
    throw new Error(`Entorno de Railway desconocido "${railway}": solo se permite staging.`);
  }
  if (env.NODE_ENV === 'production') throw new Error('No se usa con NODE_ENV=production.');
  const host = hostDeLaBase(env.DATABASE_URL);
  if (!host || !HOSTS_LOCALES.has(host)) {
    throw new Error('La base no es local ni de staging: no se borra nada.');
  }
  return 'local';
}
