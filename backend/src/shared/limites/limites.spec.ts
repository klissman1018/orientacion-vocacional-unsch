import type { ExecutionContext } from '@nestjs/common';
import { validarConfiguracion } from '../config/configuracion';
import { CLAVE_LIMITE_RUTA, crearLimitadores } from './limites';

const BASE = {
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  REDIS_URL: 'redis://localhost:6379',
  JWT_SECRET: 'x'.repeat(32),
};

/** Contexto mínimo de una ruta con (o sin) `@LimiteDeRuta`. */
function contextoDe(nombre?: string): ExecutionContext {
  const manejador = () => undefined;
  if (nombre) Reflect.defineMetadata(CLAVE_LIMITE_RUTA, nombre, manejador);
  return { getHandler: () => manejador } as unknown as ExecutionContext;
}

const limitador = (nombre: string, config = validarConfiguracion(BASE)) =>
  crearLimitadores(config).find((l) => l.name === nombre);

describe('crearLimitadores (F02, R-12)', () => {
  it('el registro admite 60 por minuto por IP por defecto', () => {
    expect(limitador('registro')).toMatchObject({ ttl: 60_000, limit: 60 });
  });

  it('el registro usa LIMITE_REGISTRO_IP_MIN', () => {
    const config = validarConfiguracion({ ...BASE, LIMITE_REGISTRO_IP_MIN: '25' });
    expect(limitador('registro', config)).toMatchObject({ ttl: 60_000, limit: 25 });
  });

  it('el general y el de login no cambian', () => {
    expect(limitador('default')).toMatchObject({ ttl: 60_000, limit: 100 });
    expect(limitador('login')).toMatchObject({ ttl: 60_000, limit: 20 });
  });

  it('el limitador de registro solo cuenta en las rutas que lo piden', () => {
    const skipIf = limitador('registro')?.skipIf as (c: ExecutionContext) => boolean;
    expect(skipIf(contextoDe('registro'))).toBe(false);
    expect(skipIf(contextoDe('login'))).toBe(true);
    expect(skipIf(contextoDe())).toBe(true);
  });
});
