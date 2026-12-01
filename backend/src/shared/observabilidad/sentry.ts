import * as Sentry from '@sentry/nestjs';
import type { ErrorEvent } from '@sentry/nestjs';
import type { Configuracion } from '../config/configuracion';

let activo = false;

/** Quita cookies, cabeceras de autenticación y, en las rutas de auth, el cuerpo de la petición. */
export function limpiarEvento(evento: ErrorEvent): ErrorEvent {
  const peticion = evento.request;
  if (peticion) {
    delete peticion.cookies;
    if (peticion.headers) {
      for (const cabecera of Object.keys(peticion.headers)) {
        if (/^(cookie|set-cookie|authorization)$/i.test(cabecera))
          delete peticion.headers[cabecera];
      }
    }
    if (peticion.url?.includes('/auth/') || peticion.url?.includes('/cuenta/')) {
      delete peticion.data;
    }
    if (peticion.query_string) delete peticion.query_string;
  }
  if (evento.user) evento.user = { id: evento.user.id };
  return evento;
}

type ConfigSentry = Pick<
  Configuracion,
  'SENTRY_DSN' | 'NODE_ENV' | 'SENTRY_ENVIRONMENT' | 'APP_VERSION'
>;

/**
 * Entorno y versión de los eventos: `SENTRY_ENVIRONMENT` (`produccion` o `staging`; por defecto,
 * `NODE_ENV`) y `APP_VERSION` (SHA de la imagen), para saber qué despliegue causó un error.
 */
export function etiquetasSentry(config: Omit<ConfigSentry, 'SENTRY_DSN'>): {
  environment: string;
  release: string | undefined;
} {
  return {
    environment: config.SENTRY_ENVIRONMENT ?? config.NODE_ENV,
    release: config.APP_VERSION,
  };
}

/**
 * Activa Sentry solo si hay `SENTRY_DSN`. Debe llamarse antes de crear la aplicación
 * (ver `src/instrument.ts`) para que la instrumentación automática funcione.
 */
export function iniciarSentry(config: ConfigSentry): boolean {
  if (!config.SENTRY_DSN || activo) return activo;
  Sentry.init({
    dsn: config.SENTRY_DSN,
    ...etiquetasSentry(config),
    sendDefaultPii: false,
    tracesSampleRate: 0,
    beforeSend: limpiarEvento,
  });
  activo = true;
  return activo;
}

/** Reporta un error no controlado (5xx). No hace nada si Sentry no está activo. */
export function reportarError(error: unknown, contexto: { requestId?: string } = {}): void {
  if (!activo) return;
  Sentry.withScope((scope) => {
    if (contexto.requestId) scope.setTag('requestId', contexto.requestId);
    Sentry.captureException(error);
  });
}
