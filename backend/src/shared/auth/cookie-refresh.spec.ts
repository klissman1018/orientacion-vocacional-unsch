import type { Response } from 'express';
import { validarConfiguracion } from '../config/configuracion';
import { borrarCookieRefresh, ponerCookieRefresh } from './cookie-refresh';

const config = validarConfiguracion({
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  REDIS_URL: 'redis://localhost:6379',
  JWT_SECRET: 'x'.repeat(32),
});

function respuestaFalsa() {
  return { cookie: jest.fn(), clearCookie: jest.fn() };
}

describe('cookie del refresh (research R-03, T165)', () => {
  it('se emite con HttpOnly, Secure, SameSite=Strict, Path=/api/v1/auth y 7 días', () => {
    const res = respuestaFalsa();
    ponerCookieRefresh(res as unknown as Response, 'token', config);
    expect(res.cookie).toHaveBeenCalledWith('rt', 'token', {
      httpOnly: true,
      secure: true,
      sameSite: 'strict',
      path: '/api/v1/auth',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
  });

  it('se borra con los mismos atributos con los que se creó', () => {
    const res = respuestaFalsa();
    borrarCookieRefresh(res as unknown as Response, config);
    expect(res.clearCookie).toHaveBeenCalledWith('rt', {
      httpOnly: true,
      secure: true,
      sameSite: 'strict',
      path: '/api/v1/auth',
    });
  });
});
