import { comprobarEntornoLimpieza, filtroCorreos } from './limpieza-prueba';

const LOCAL = 'postgresql://u:p@localhost:5433/orientacion_carga';

describe('filtroCorreos', () => {
  it('sin patrón: todas las *@prueba.local', () => {
    expect(filtroCorreos()).toEqual({ endsWith: '@prueba.local' });
  });

  it('--patron k6- borra solo k6-*@prueba.local', () => {
    expect(filtroCorreos('k6-')).toEqual({ startsWith: 'k6-', endsWith: '@prueba.local' });
    expect(filtroCorreos('aula-')).toEqual({ startsWith: 'aula-', endsWith: '@prueba.local' });
  });

  it.each(['k6', '', '%', 'k6-%', 'K6-', 'k6-@x', '-'])('rechaza el patrón %p', (patron) => {
    expect(() => filtroCorreos(patron)).toThrow(/Patrón no válido/);
  });
});

describe('comprobarEntornoLimpieza', () => {
  it('se niega con SENTRY_ENVIRONMENT=produccion aunque la base parezca local', () => {
    expect(() =>
      comprobarEntornoLimpieza({ SENTRY_ENVIRONMENT: 'produccion', DATABASE_URL: LOCAL }),
    ).toThrow(/producción/);
  });

  it('se niega en el entorno production de Railway', () => {
    expect(() => comprobarEntornoLimpieza({ RAILWAY_ENVIRONMENT_NAME: 'production' })).toThrow(
      /producción/,
    );
  });

  it('se niega en otro entorno de Railway', () => {
    expect(() => comprobarEntornoLimpieza({ RAILWAY_ENVIRONMENT_NAME: 'pr-12' })).toThrow(
      /desconocido/,
    );
  });

  it('en staging de Railway se permite aunque NODE_ENV sea production', () => {
    expect(
      comprobarEntornoLimpieza({
        RAILWAY_ENVIRONMENT_NAME: 'staging',
        SENTRY_ENVIRONMENT: 'staging',
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://u:p@postgres.railway.internal:5432/railway',
      }),
    ).toBe('staging');
  });

  it('fuera de Railway solo con una base local', () => {
    expect(comprobarEntornoLimpieza({ DATABASE_URL: LOCAL })).toBe('local');
    expect(
      comprobarEntornoLimpieza({ DATABASE_URL: 'postgresql://u:p@host.docker.internal:5433/x' }),
    ).toBe('local');
    expect(() =>
      comprobarEntornoLimpieza({ DATABASE_URL: 'postgresql://u:p@db.ejemplo.com:5432/x' }),
    ).toThrow(/no es local/);
    expect(() => comprobarEntornoLimpieza({})).toThrow(/no es local/);
  });

  it('fuera de Railway se niega con NODE_ENV=production', () => {
    expect(() => comprobarEntornoLimpieza({ NODE_ENV: 'production', DATABASE_URL: LOCAL })).toThrow(
      /NODE_ENV/,
    );
  });
});
