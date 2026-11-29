import { describe, expect, it } from 'vitest';
import { resolverEntorno } from './entorno';

/** Variables de Vite de una compilación de producción (`vite build`), salvo que se indique. */
const BUILD = { DEV: false };

describe('resolverEntorno (F02, research R-02)', () => {
  it('impulsov.com → API de producción y entorno produccion', () => {
    expect(resolverEntorno('impulsov.com', BUILD)).toMatchObject({
      nombre: 'produccion',
      baseApi: 'https://api.impulsov.com/api/v1',
    });
  });

  it('staging.impulsov.com → API de staging y entorno staging', () => {
    expect(resolverEntorno('staging.impulsov.com', BUILD)).toMatchObject({
      nombre: 'staging',
      baseApi: 'https://api-staging.impulsov.com/api/v1',
    });
  });

  it.each([
    'localhost',
    '127.0.0.1',
    'www.impulsov.com',
    'impulsov.com.evil.test',
    'otro.dominio.pe',
  ])('%s → /api/v1 (proxy de Vite) y entorno local', (host) => {
    expect(resolverEntorno(host, BUILD)).toMatchObject({ nombre: 'local', baseApi: '/api/v1' });
  });

  it('VITE_API_URL sobrescribe la API en desarrollo', () => {
    expect(
      resolverEntorno('localhost', { DEV: true, VITE_API_URL: 'http://localhost:3000/api/v1' }),
    ).toMatchObject({ nombre: 'local', baseApi: 'http://localhost:3000/api/v1' });
  });

  it('VITE_API_URL no cambia la API de una compilación desplegada', () => {
    expect(
      resolverEntorno('impulsov.com', { DEV: false, VITE_API_URL: 'http://localhost:3000/api/v1' }),
    ).toMatchObject({ baseApi: 'https://api.impulsov.com/api/v1' });
  });

  it('la versión sale de VITE_APP_VERSION', () => {
    expect(resolverEntorno('impulsov.com', { ...BUILD, VITE_APP_VERSION: 'abc1234' }).version).toBe(
      'abc1234',
    );
    expect(resolverEntorno('impulsov.com', BUILD).version).toBeUndefined();
  });
});
