import type { CookieOptions, Request, Response } from 'express';
import type { Configuracion } from '../config/configuracion';

export const NOMBRE_COOKIE_REFRESH = 'rt';
/** La cookie solo viaja a las rutas de sesión (research R-03). */
export const RUTA_COOKIE_REFRESH = '/api/v1/auth';

function opcionesBase(config: Configuracion): CookieOptions {
  return {
    httpOnly: true,
    secure: config.COOKIE_SECURE,
    sameSite: 'strict',
    path: RUTA_COOKIE_REFRESH,
  };
}

/** `Set-Cookie: rt=…; HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth; Max-Age=604800`. */
export function ponerCookieRefresh(res: Response, token: string, config: Configuracion): void {
  res.cookie(NOMBRE_COOKIE_REFRESH, token, {
    ...opcionesBase(config),
    maxAge: config.REFRESH_TTL_DIAS * 24 * 60 * 60 * 1000,
  });
}

/** Borra la cookie con los mismos atributos con los que se creó. */
export function borrarCookieRefresh(res: Response, config: Configuracion): void {
  res.clearCookie(NOMBRE_COOKIE_REFRESH, opcionesBase(config));
}

/** Valor de la cookie `rt` (requiere `cookie-parser`). */
export function leerCookieRefresh(req: Request): string | undefined {
  const cookies = req.cookies as Record<string, unknown> | undefined;
  const valor = cookies?.[NOMBRE_COOKIE_REFRESH];
  return typeof valor === 'string' && valor.length > 0 ? valor : undefined;
}
