import { validarConfiguracion } from './configuracion';

const BASE = {
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  REDIS_URL: 'redis://localhost:6379',
  JWT_SECRET: 'x'.repeat(32),
};

describe('validarConfiguracion', () => {
  it('acepta la configuración mínima y aplica los valores por defecto', () => {
    const config = validarConfiguracion(BASE);
    expect(config.PORT).toBe(3000);
    expect(config.JWT_ACCESS_TTL).toBe(900);
    expect(config.BCRYPT_COST).toBe(12);
    expect(config.COOKIE_SECURE).toBe(true);
    expect(config.CORS_ORIGINS).toEqual([]);
  });

  it('convierte números, booleanos y listas desde texto', () => {
    const config = validarConfiguracion({
      ...BASE,
      PORT: '4000',
      COOKIE_SECURE: 'false',
      CORS_ORIGINS: 'http://a.test, http://b.test',
      SENTRY_DSN: '',
    });
    expect(config.PORT).toBe(4000);
    expect(config.COOKIE_SECURE).toBe(false);
    expect(config.CORS_ORIGINS).toEqual(['http://a.test', 'http://b.test']);
    expect(config.SENTRY_DSN).toBeUndefined();
  });

  it('falla si falta JWT_SECRET', () => {
    const { JWT_SECRET: _omitido, ...sinSecreto } = BASE;
    expect(() => validarConfiguracion(sinSecreto)).toThrow(/JWT_SECRET/);
    expect(() => validarConfiguracion({ ...BASE, JWT_SECRET: '' })).toThrow(/JWT_SECRET/);
  });

  it('falla si JWT_SECRET tiene menos de 32 caracteres', () => {
    expect(() => validarConfiguracion({ ...BASE, JWT_SECRET: 'x'.repeat(31) })).toThrow(
      /32 caracteres/,
    );
  });

  it('se niega a arrancar con LOGIN_LOCK_DISABLED=true en producción', () => {
    expect(() =>
      validarConfiguracion({ ...BASE, NODE_ENV: 'production', LOGIN_LOCK_DISABLED: 'true' }),
    ).toThrow(/LOGIN_LOCK_DISABLED/);
    expect(
      validarConfiguracion({ ...BASE, NODE_ENV: 'loadtest', LOGIN_LOCK_DISABLED: 'true' })
        .LOGIN_LOCK_DISABLED,
    ).toBe(true);
  });

  it('rechaza un NODE_ENV desconocido', () => {
    expect(() => validarConfiguracion({ ...BASE, NODE_ENV: 'staging' })).toThrow(/NODE_ENV/);
  });

  // --- Revisión de seguridad (T165) ---
  const PRODUCCION = { ...BASE, NODE_ENV: 'production', CORS_ORIGINS: 'https://rutawari.pe' };

  it('LOGIN_LOCK_DISABLED=true solo se acepta con NODE_ENV=loadtest', () => {
    for (const entorno of ['development', 'test', 'production']) {
      expect(() =>
        validarConfiguracion({ ...BASE, NODE_ENV: entorno, LOGIN_LOCK_DISABLED: 'true' }),
      ).toThrow(/LOGIN_LOCK_DISABLED/);
    }
  });

  it('en producción exige la cookie Secure', () => {
    expect(() => validarConfiguracion({ ...PRODUCCION, COOKIE_SECURE: 'false' })).toThrow(
      /COOKIE_SECURE/,
    );
    expect(validarConfiguracion(PRODUCCION).COOKIE_SECURE).toBe(true);
  });

  it('CORS nunca admite "*" y en producción necesita al menos un origen', () => {
    expect(() => validarConfiguracion({ ...BASE, CORS_ORIGINS: 'http://a.test,*' })).toThrow(
      /CORS_ORIGINS/,
    );
    expect(() => validarConfiguracion({ ...PRODUCCION, CORS_ORIGINS: '' })).toThrow(/CORS_ORIGINS/);
  });
});
