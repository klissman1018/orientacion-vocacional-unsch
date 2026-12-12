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
  const PRODUCCION = {
    ...BASE,
    NODE_ENV: 'production',
    CORS_ORIGINS: 'https://rutawari.pe',
    ORIGEN_BORDE_SECRETO: 'o'.repeat(32),
    IP_CLIENTE_CABECERA: 'cf-connecting-ip',
  };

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

  // --- F02: borde, versión y worker (contracts/variables-y-secretos.md §7) ---
  describe('F02', () => {
    it('ORIGEN_BORDE_SECRETO es obligatorio en producción', () => {
      const { ORIGEN_BORDE_SECRETO: _o, IP_CLIENTE_CABECERA: _i, ...sinBorde } = PRODUCCION;
      expect(() => validarConfiguracion(sinBorde)).toThrow(/ORIGEN_BORDE_SECRETO/);
    });

    it('cada valor de ORIGEN_BORDE_SECRETO tiene 32 caracteres o más y admite dos durante la rotación', () => {
      expect(() =>
        validarConfiguracion({ ...PRODUCCION, ORIGEN_BORDE_SECRETO: 'o'.repeat(31) }),
      ).toThrow(/ORIGEN_BORDE_SECRETO/);
      expect(() =>
        validarConfiguracion({
          ...PRODUCCION,
          ORIGEN_BORDE_SECRETO: `${'a'.repeat(32)},${'b'.repeat(10)}`,
        }),
      ).toThrow(/ORIGEN_BORDE_SECRETO/);
      const config = validarConfiguracion({
        ...PRODUCCION,
        ORIGEN_BORDE_SECRETO: ` ${'a'.repeat(32)} , ${'b'.repeat(40)} `,
      });
      expect(config.ORIGEN_BORDE_SECRETO).toEqual(['a'.repeat(32), 'b'.repeat(40)]);
    });

    it('IP_CLIENTE_CABECERA sin ORIGEN_BORDE_SECRETO es un error (la cabecera se podría falsear)', () => {
      expect(() =>
        validarConfiguracion({ ...BASE, IP_CLIENTE_CABECERA: 'cf-connecting-ip' }),
      ).toThrow(/IP_CLIENTE_CABECERA/);
      const config = validarConfiguracion({
        ...BASE,
        IP_CLIENTE_CABECERA: 'CF-Connecting-IP',
        ORIGEN_BORDE_SECRETO: 'o'.repeat(32),
      });
      expect(config.IP_CLIENTE_CABECERA).toBe('cf-connecting-ip');
    });

    it('IP_CLIENTE_CABECERA es obligatoria en producción', () => {
      const { IP_CLIENTE_CABECERA: _i, ...sinCabecera } = PRODUCCION;
      expect(() => validarConfiguracion(sinCabecera)).toThrow(/IP_CLIENTE_CABECERA/);
      expect(validarConfiguracion(PRODUCCION).IP_CLIENTE_CABECERA).toBe('cf-connecting-ip');
    });

    it('fuera de producción el borde es opcional', () => {
      const config = validarConfiguracion(BASE);
      expect(config.ORIGEN_BORDE_SECRETO).toEqual([]);
      expect(config.IP_CLIENTE_CABECERA).toBeUndefined();
    });

    it('NODE_ENV=loadtest es imposible en producción (Sentry o Railway)', () => {
      const carga = { ...BASE, NODE_ENV: 'loadtest', LOGIN_LOCK_DISABLED: 'true' };
      expect(() => validarConfiguracion({ ...carga, SENTRY_ENVIRONMENT: 'produccion' })).toThrow(
        /NODE_ENV=loadtest está prohibido en producción/,
      );
      expect(() =>
        validarConfiguracion({ ...carga, RAILWAY_ENVIRONMENT_NAME: 'production' }),
      ).toThrow(/NODE_ENV=loadtest está prohibido en producción/);
      const staging = validarConfiguracion({
        ...carga,
        SENTRY_ENVIRONMENT: 'staging',
        RAILWAY_ENVIRONMENT_NAME: 'staging',
      });
      expect(staging.NODE_ENV).toBe('loadtest');
    });

    it('WORKER_REPOSO_MIN se rechaza con SENTRY_ENVIRONMENT=produccion', () => {
      expect(() =>
        validarConfiguracion({
          ...PRODUCCION,
          SENTRY_ENVIRONMENT: 'produccion',
          WORKER_REPOSO_MIN: '15',
        }),
      ).toThrow(/WORKER_REPOSO_MIN/);
      const staging = validarConfiguracion({
        ...PRODUCCION,
        SENTRY_ENVIRONMENT: 'staging',
        WORKER_REPOSO_MIN: '15',
      });
      expect(staging.WORKER_REPOSO_MIN).toBe(15);
      expect(() => validarConfiguracion({ ...BASE, WORKER_REPOSO_MIN: '0' })).toThrow(
        /WORKER_REPOSO_MIN/,
      );
    });

    it('SENTRY_ENVIRONMENT, APP_VERSION y WORKER_HEARTBEAT_URL son opcionales', () => {
      const vacio = validarConfiguracion({
        ...BASE,
        SENTRY_ENVIRONMENT: '',
        APP_VERSION: '',
        WORKER_HEARTBEAT_URL: '',
        WORKER_REPOSO_MIN: '',
      });
      expect(vacio.SENTRY_ENVIRONMENT).toBeUndefined();
      expect(vacio.APP_VERSION).toBeUndefined();
      expect(vacio.WORKER_HEARTBEAT_URL).toBeUndefined();
      expect(vacio.WORKER_REPOSO_MIN).toBeUndefined();

      const lleno = validarConfiguracion({
        ...BASE,
        SENTRY_ENVIRONMENT: 'staging',
        APP_VERSION: '0123abc',
        WORKER_HEARTBEAT_URL: 'https://uptime.betterstack.com/api/v1/heartbeat/abc',
      });
      expect(lleno.SENTRY_ENVIRONMENT).toBe('staging');
      expect(lleno.APP_VERSION).toBe('0123abc');
      expect(lleno.WORKER_HEARTBEAT_URL).toMatch(/^https:/);
    });

    it('LIMITE_REGISTRO_IP_MIN vale 60 por defecto y admite de 1 a 1000 (R-12)', () => {
      expect(validarConfiguracion(BASE).LIMITE_REGISTRO_IP_MIN).toBe(60);
      expect(
        validarConfiguracion({ ...BASE, LIMITE_REGISTRO_IP_MIN: '' }).LIMITE_REGISTRO_IP_MIN,
      ).toBe(60);
      expect(
        validarConfiguracion({ ...BASE, LIMITE_REGISTRO_IP_MIN: '1' }).LIMITE_REGISTRO_IP_MIN,
      ).toBe(1);
      expect(
        validarConfiguracion({ ...BASE, LIMITE_REGISTRO_IP_MIN: '1000' }).LIMITE_REGISTRO_IP_MIN,
      ).toBe(1000);
      for (const invalido of ['0', '1001', '2.5', 'sesenta']) {
        expect(() => validarConfiguracion({ ...BASE, LIMITE_REGISTRO_IP_MIN: invalido })).toThrow(
          /LIMITE_REGISTRO_IP_MIN/,
        );
      }
    });

    it('WORKER_HEARTBEAT_URL debe ser https', () => {
      expect(() =>
        validarConfiguracion({ ...BASE, WORKER_HEARTBEAT_URL: 'http://ejemplo.test/latido' }),
      ).toThrow(/WORKER_HEARTBEAT_URL/);
    });
  });
});
