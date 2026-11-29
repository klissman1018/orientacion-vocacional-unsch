import type { HeadersObject } from '@nestjs/swagger';

/** Cabecera `Set-Cookie` de la cookie del refresh (research R-03), para la documentación. */
export const COOKIE_RT: HeadersObject = {
  'Set-Cookie': {
    description:
      '`rt=<token>; HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth; Max-Age=604800` ' +
      '(Secure se omite solo con COOKIE_SECURE=false en desarrollo)',
    schema: { type: 'string' },
  },
};

/** La misma cookie, borrada (`Expires` en el pasado, mismos atributos). */
export const COOKIE_BORRADA: HeadersObject = {
  'Set-Cookie': {
    description:
      '`rt=; HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth; Expires=Thu, 01 Jan 1970 00:00:00 GMT`',
    schema: { type: 'string' },
  },
};
