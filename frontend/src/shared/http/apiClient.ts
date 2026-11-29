import { ENTORNO } from '../config/entorno';
import { errorDeRed, errorDesdeRespuesta, type ErrorApi } from './problema';
import type { SesionDto } from './tipos';
import * as token from './token';

/**
 * Base de la API según el dominio (F02, R-02): `api.impulsov.com` en producción,
 * `api-staging.impulsov.com` en staging y `/api/v1` (proxy de Vite) en local y E2E.
 */
export const BASE_API: string = ENTORNO.baseApi;

export const RUTA_REFRESH = '/auth/refresh';

// --- Eventos de sesión ---
export interface EventosSesion {
  /** El refresh falló: la sesión terminó y hay que volver a ingresar. */
  'sesion-terminada': undefined;
  /** El refresh funcionó: llega la sesión nueva (token y datos del usuario). */
  'sesion-renovada': SesionDto;
}

const bus = new EventTarget();

export function emitir<E extends keyof EventosSesion>(evento: E, detalle?: EventosSesion[E]): void {
  bus.dispatchEvent(new CustomEvent(evento, { detail: detalle }));
}

/** Se suscribe a un evento de sesión; devuelve la función para desuscribirse. */
export function escuchar<E extends keyof EventosSesion>(
  evento: E,
  manejador: (detalle: EventosSesion[E]) => void,
): () => void {
  const envoltura = (e: Event) => manejador((e as CustomEvent<EventosSesion[E]>).detail);
  bus.addEventListener(evento, envoltura);
  return () => bus.removeEventListener(evento, envoltura);
}

// --- Peticiones ---
export interface OpcionesPeticion {
  metodo?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  cuerpo?: unknown;
  signal?: AbortSignal;
  /** Si es `false`, no envía el access token ni intenta renovarlo (rutas públicas). */
  autenticar?: boolean;
}

async function enviar(ruta: string, opciones: OpcionesPeticion, accessToken: string | null) {
  const cabeceras: Record<string, string> = { Accept: 'application/json' };
  if (opciones.cuerpo !== undefined) cabeceras['Content-Type'] = 'application/json';
  if (accessToken) cabeceras.Authorization = `Bearer ${accessToken}`;

  try {
    return await fetch(`${BASE_API}${ruta}`, {
      method: opciones.metodo ?? 'GET',
      headers: cabeceras,
      body: opciones.cuerpo === undefined ? undefined : JSON.stringify(opciones.cuerpo),
      // La cookie HttpOnly del refresh solo viaja con credentials (research R-05).
      credentials: 'include',
      signal: opciones.signal,
    });
  } catch (causa) {
    if (causa instanceof DOMException && causa.name === 'AbortError') throw causa;
    throw errorDeRed(causa);
  }
}

async function leer<T>(respuesta: Response): Promise<T> {
  if (respuesta.status === 204) return undefined as T;
  const texto = await respuesta.text();
  return (texto ? JSON.parse(texto) : undefined) as T;
}

let refreshEnCurso: Promise<SesionDto> | null = null;

/**
 * `POST /auth/refresh` **compartido** (single-flight): si varias peticiones descubren a la vez
 * que el token venció, todas esperan la misma renovación. Guarda el token nuevo y emite
 * `sesion-renovada`. Si falla, lanza el error (quien llama decide si terminar la sesión).
 */
export function refrescarSesion(): Promise<SesionDto> {
  refreshEnCurso ??= (async () => {
    try {
      const respuesta = await enviar(RUTA_REFRESH, { metodo: 'POST' }, null);
      if (!respuesta.ok) throw await errorDesdeRespuesta(respuesta);
      const sesion = await leer<SesionDto>(respuesta);
      token.guardar(sesion.accessToken);
      emitir('sesion-renovada', sesion);
      return sesion;
    } finally {
      refreshEnCurso = null;
    }
  })();
  return refreshEnCurso;
}

/**
 * Llama a la API. Ante un 401 `token_expirado` renueva la sesión una sola vez y reintenta una
 * vez; si la renovación falla, limpia el token, emite `sesion-terminada` y lanza el error.
 * Los errores siempre son `ErrorApi`.
 */
export async function api<T>(ruta: string, opciones: OpcionesPeticion = {}): Promise<T> {
  const autenticar = opciones.autenticar ?? true;
  const tokenUsado = autenticar ? token.obtener() : null;
  let respuesta = await enviar(ruta, opciones, tokenUsado);

  if (autenticar && respuesta.status === 401) {
    const error = await errorDesdeRespuesta(respuesta.clone());
    if (error.code === 'token_expirado') {
      respuesta = await reintentarConTokenNuevo(ruta, opciones, tokenUsado, error);
    }
  }

  if (!respuesta.ok) throw await errorDesdeRespuesta(respuesta);
  return leer<T>(respuesta);
}

async function reintentarConTokenNuevo(
  ruta: string,
  opciones: OpcionesPeticion,
  tokenUsado: string | null,
  errorOriginal: ErrorApi,
): Promise<Response> {
  // Si otra petición ya renovó el token mientras esta viajaba, basta con reintentar.
  const actual = token.obtener();
  if (!actual || actual === tokenUsado) {
    try {
      await renovarParaReintentar();
    } catch {
      throw errorOriginal;
    }
  }
  // Un solo reintento: si vuelve a fallar, el error sube tal cual (sin bucles).
  return enviar(ruta, opciones, token.obtener());
}

let renovacionEnCurso: Promise<void> | null = null;

/**
 * Renovación compartida por las peticiones que esperan reintentar. Si falla, limpia el token y
 * emite `sesion-terminada` **una sola vez** para todas ellas, porque comparten esta promesa.
 */
function renovarParaReintentar(): Promise<void> {
  renovacionEnCurso ??= refrescarSesion()
    .then(
      () => undefined,
      (error: unknown) => {
        token.limpiar();
        emitir('sesion-terminada');
        throw error;
      },
    )
    .finally(() => {
      renovacionEnCurso = null;
    });
  return renovacionEnCurso;
}
