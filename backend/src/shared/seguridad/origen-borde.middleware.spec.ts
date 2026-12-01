import { timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import {
  CABECERA_ORIGEN_BORDE,
  crearMiddlewareOrigenBorde,
  esDesdeBorde,
  origenValido,
} from './origen-borde.middleware';

jest.mock('node:crypto', () => {
  const real = jest.requireActual<typeof import('node:crypto')>('node:crypto');
  return { ...real, timingSafeEqual: jest.fn(real.timingSafeEqual) };
});

const SECRETO = 'a'.repeat(32);
const SECRETO_NUEVO = 'b'.repeat(40);

function peticion(opciones: { metodo?: string; ruta?: string; origen?: string } = {}): Request {
  const headers: Record<string, string> = {};
  if (opciones.origen !== undefined) headers[CABECERA_ORIGEN_BORDE] = opciones.origen;
  const ruta = opciones.ruta ?? '/api/v1/carreras/opciones';
  return {
    method: opciones.metodo ?? 'GET',
    path: ruta,
    originalUrl: ruta,
    headers,
  } as unknown as Request;
}

function respuesta() {
  const res = {
    statusCode: 200,
    cabeceras: {} as Record<string, string>,
    cuerpo: undefined as string | undefined,
    status(codigo: number) {
      res.statusCode = codigo;
      return res;
    },
    setHeader(nombre: string, valor: string) {
      res.cabeceras[nombre.toLowerCase()] = valor;
      return res;
    },
    end(cuerpo: string) {
      res.cuerpo = cuerpo;
      return res;
    },
  };
  return res;
}

function ejecutar(secretos: string[], req: Request) {
  const res = respuesta();
  const next = jest.fn();
  crearMiddlewareOrigenBorde({ ORIGEN_BORDE_SECRETO: secretos })(
    req,
    res as unknown as Response,
    next as unknown as NextFunction,
  );
  return { res, next };
}

describe('Origen del borde (F02, R-11)', () => {
  it('sin secreto configurado deja pasar todo (local y pruebas)', () => {
    const req = peticion();
    const { next, res } = ejecutar([], req);
    expect(next).toHaveBeenCalledTimes(1);
    expect(res.cuerpo).toBeUndefined();
    expect(esDesdeBorde(req)).toBe(false);
  });

  it.each([
    ['sin la cabecera', undefined],
    ['con un valor incorrecto', 'x'.repeat(32)],
    ['con un prefijo del valor', SECRETO.slice(0, 31)],
  ])('responde 403 origen_no_permitido %s', (_caso, origen) => {
    const { next, res } = ejecutar([SECRETO], peticion({ origen }));
    expect(next).not.toHaveBeenCalled();
    expect(res.statusCode).toBe(403);
    expect(res.cabeceras['content-type']).toBe('application/problem+json');
    expect(res.cabeceras['cache-control']).toBe('no-store');
    const cuerpo = JSON.parse(res.cuerpo!) as Record<string, unknown>;
    expect(cuerpo).toMatchObject({
      type: '/problemas/origen_no_permitido',
      status: 403,
      code: 'origen_no_permitido',
      instance: '/api/v1/carreras/opciones',
    });
    expect(res.cuerpo).not.toContain(SECRETO);
  });

  it('con el valor correcto deja pasar y marca la petición como venida del borde', () => {
    const req = peticion({ origen: SECRETO });
    const { next } = ejecutar([SECRETO], req);
    expect(next).toHaveBeenCalledTimes(1);
    expect(esDesdeBorde(req)).toBe(true);
  });

  it('acepta cualquiera de los dos valores durante una rotación', () => {
    const conAnterior = ejecutar([SECRETO, SECRETO_NUEVO], peticion({ origen: SECRETO }));
    const conNuevo = ejecutar([SECRETO, SECRETO_NUEVO], peticion({ origen: SECRETO_NUEVO }));
    expect(conAnterior.next).toHaveBeenCalledTimes(1);
    expect(conNuevo.next).toHaveBeenCalledTimes(1);
  });

  it('GET /health siempre pasa (healthcheck de Railway), sin marcarla como del borde', () => {
    const req = peticion({ ruta: '/health' });
    const { next } = ejecutar([SECRETO], req);
    expect(next).toHaveBeenCalledTimes(1);
    expect(esDesdeBorde(req)).toBe(false);
    const post = ejecutar([SECRETO], peticion({ metodo: 'POST', ruta: '/health' }));
    expect(post.res.statusCode).toBe(403);
  });

  it('compara en tiempo constante: usa timingSafeEqual y revisa todos los valores', () => {
    const espia = timingSafeEqual as jest.MockedFunction<typeof timingSafeEqual>;
    espia.mockClear();
    expect(origenValido(SECRETO, [SECRETO, SECRETO_NUEVO])).toBe(true);
    expect(espia).toHaveBeenCalledTimes(2);
    espia.mockClear();
    expect(origenValido('corto', [SECRETO])).toBe(false);
    expect(espia).toHaveBeenCalledTimes(1);
    expect(origenValido(undefined, [SECRETO])).toBe(false);
    expect(origenValido([SECRETO, SECRETO], [SECRETO])).toBe(false);
  });
});
