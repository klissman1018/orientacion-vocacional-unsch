import type { Request } from 'express';
import { aplicarIpCliente, resolverIpCliente } from './ip-cliente';
import { marcarDesdeBorde } from './origen-borde.middleware';

type Config = Parameters<typeof resolverIpCliente>[1];

const PRODUCCION: Config = { NODE_ENV: 'production', IP_CLIENTE_CABECERA: 'cf-connecting-ip' };

/** Petición con la IP que calcularía Express (`trust proxy`) y las cabeceras dadas. */
function peticion(
  cabeceras: Record<string, string>,
  opciones: { ipExpress?: string; borde?: boolean } = {},
): Request {
  const req = Object.create({ ip: opciones.ipExpress ?? '10.0.0.9', ips: [] }) as Request;
  Object.assign(req, { headers: cabeceras });
  if (opciones.borde) marcarDesdeBorde(req);
  return req;
}

describe('IP del cliente (F02, FR-020)', () => {
  it('con un origen de borde válido usa la cabecera configurada', () => {
    const req = peticion(
      { 'cf-connecting-ip': '200.48.1.7', 'x-forwarded-for': '1.1.1.1' },
      { borde: true },
    );
    expect(resolverIpCliente(req, PRODUCCION)).toBe('200.48.1.7');
  });

  it('acepta IPv6 en la cabecera', () => {
    const req = peticion({ 'cf-connecting-ip': '2001:db8::1' }, { borde: true });
    expect(resolverIpCliente(req, PRODUCCION)).toBe('2001:db8::1');
  });

  it('sin un origen de borde válido no usa la cabecera (se podría falsear)', () => {
    const req = peticion({ 'cf-connecting-ip': '6.6.6.6' });
    expect(resolverIpCliente(req, PRODUCCION)).toBe('10.0.0.9');
  });

  it('ignora un valor de cabecera que no es una IP', () => {
    const req = peticion({ 'cf-connecting-ip': 'no-es-ip' }, { borde: true });
    expect(resolverIpCliente(req, PRODUCCION)).toBe('10.0.0.9');
  });

  it('con NODE_ENV=loadtest usa la primera IP de X-Forwarded-For (la que envía k6)', () => {
    const req = peticion(
      { 'x-forwarded-for': ' 198.51.100.23 , 172.70.1.1', 'cf-connecting-ip': '172.70.1.1' },
      { borde: true },
    );
    expect(resolverIpCliente(req, { ...PRODUCCION, NODE_ENV: 'loadtest' })).toBe('198.51.100.23');
  });

  it('con NODE_ENV=loadtest prefiere x-ip-simulada aunque un proxy haya cambiado X-Forwarded-For', () => {
    const req = peticion(
      { 'x-ip-simulada': '10.0.0.7', 'x-forwarded-for': '172.70.1.1, 10.1.2.3' },
      { borde: true },
    );
    expect(resolverIpCliente(req, { ...PRODUCCION, NODE_ENV: 'loadtest' })).toBe('10.0.0.7');
  });

  it('con NODE_ENV=loadtest ignora una x-ip-simulada que no es una IP', () => {
    const req = peticion({ 'x-ip-simulada': 'no-es-ip', 'x-forwarded-for': '198.51.100.23' });
    expect(resolverIpCliente(req, { NODE_ENV: 'loadtest' })).toBe('198.51.100.23');
  });

  it('fuera de loadtest nunca confía en x-ip-simulada (ni en producción ni en desarrollo)', () => {
    const falsa = { 'x-ip-simulada': '198.51.100.23', 'cf-connecting-ip': '200.48.1.7' };
    expect(resolverIpCliente(peticion(falsa, { borde: true }), PRODUCCION)).toBe('200.48.1.7');
    for (const NODE_ENV of ['production', 'development', 'test'] as const) {
      expect(resolverIpCliente(peticion(falsa), { NODE_ENV })).toBe('10.0.0.9');
    }
  });

  it('fuera de loadtest nunca confía en X-Forwarded-For (ni en producción ni en desarrollo)', () => {
    const falsa = { 'x-forwarded-for': '198.51.100.23' };
    expect(resolverIpCliente(peticion(falsa, { borde: true }), PRODUCCION)).toBe('10.0.0.9');
    for (const NODE_ENV of ['production', 'development', 'test'] as const) {
      expect(resolverIpCliente(peticion(falsa), { NODE_ENV })).toBe('10.0.0.9');
    }
  });

  it('sin configuración deja la IP de Express (trust proxy con TRUST_PROXY_HOPS, como en F01)', () => {
    const req = peticion({ 'x-forwarded-for': '1.2.3.4', 'cf-connecting-ip': '5.6.7.8' });
    expect(resolverIpCliente(req, { NODE_ENV: 'development' })).toBe('10.0.0.9');
  });

  it('aplicarIpCliente reemplaza req.ip (y vacía req.ips) para el throttler y el bloqueo', () => {
    const req = peticion({ 'cf-connecting-ip': '200.48.1.7' }, { borde: true });
    aplicarIpCliente(req, PRODUCCION);
    expect(req.ip).toBe('200.48.1.7');
    expect(req.ips).toEqual([]);

    const local = peticion({}, { ipExpress: '127.0.0.1' });
    aplicarIpCliente(local, { NODE_ENV: 'development' });
    expect(local.ip).toBe('127.0.0.1');
  });
});
