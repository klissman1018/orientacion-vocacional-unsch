import type { Response } from 'express';
import { swaggerHabilitado } from '../../configurar-app';
import { validarConfiguracion } from '../config/configuracion';
import { ProblemaException } from '../errores/problema.exception';
import { MetricasHttp } from './metricas';
import { MetricasController } from './metricas.controller';

const BASE = {
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  REDIS_URL: 'redis://localhost:6379',
  JWT_SECRET: 'x'.repeat(32),
  CORS_ORIGINS: 'https://rutawari.pe',
  ORIGEN_BORDE_SECRETO: 'o'.repeat(32),
  IP_CLIENTE_CABECERA: 'cf-connecting-ip',
};

function controlador(entorno: Record<string, string>) {
  const res = { setHeader: jest.fn(), send: jest.fn() };
  const metricas = {
    registro: { contentType: 'text/plain', metrics: jest.fn().mockResolvedValue('m 1') },
  } as unknown as MetricasHttp;
  return {
    res,
    c: new MetricasController(metricas, validarConfiguracion({ ...BASE, ...entorno })),
  };
}

describe('Operación en producción (T165)', () => {
  it('/metrics sin METRICS_TOKEN queda cerrado en producción', async () => {
    const { c, res } = controlador({ NODE_ENV: 'production' });
    await expect(c.exponer(undefined, res as unknown as Response)).rejects.toBeInstanceOf(
      ProblemaException,
    );
    expect(res.send).not.toHaveBeenCalled();
  });

  it('/metrics con METRICS_TOKEN exige ese Bearer exacto', async () => {
    const token = 'm'.repeat(24);
    const { c, res } = controlador({ NODE_ENV: 'production', METRICS_TOKEN: token });
    await expect(c.exponer('Bearer otro', res as unknown as Response)).rejects.toBeInstanceOf(
      ProblemaException,
    );
    await c.exponer(`Bearer ${token}`, res as unknown as Response);
    expect(res.send).toHaveBeenCalledWith('m 1');
  });

  it('Swagger está desactivado en producción salvo que se active a propósito', () => {
    expect(swaggerHabilitado(validarConfiguracion({ ...BASE, NODE_ENV: 'production' }))).toBe(
      false,
    );
    expect(swaggerHabilitado(validarConfiguracion({ ...BASE, NODE_ENV: 'development' }))).toBe(
      true,
    );
  });
});
