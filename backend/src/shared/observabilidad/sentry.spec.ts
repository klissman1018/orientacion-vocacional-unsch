import * as Sentry from '@sentry/nestjs';
import { etiquetasSentry, iniciarSentry } from './sentry';

jest.mock('@sentry/nestjs', () => ({ init: jest.fn(), withScope: jest.fn() }));

describe('Sentry: versión y entorno (F02, T011)', () => {
  it('release toma APP_VERSION y environment toma SENTRY_ENVIRONMENT', () => {
    expect(
      etiquetasSentry({
        NODE_ENV: 'production',
        SENTRY_ENVIRONMENT: 'staging',
        APP_VERSION: 'abc123',
      }),
    ).toEqual({ environment: 'staging', release: 'abc123' });
  });

  it('sin SENTRY_ENVIRONMENT usa NODE_ENV, y sin APP_VERSION no fija release', () => {
    expect(etiquetasSentry({ NODE_ENV: 'development' })).toEqual({
      environment: 'development',
      release: undefined,
    });
  });

  it('iniciarSentry pasa esas etiquetas a Sentry.init y no hace nada sin DSN', () => {
    expect(iniciarSentry({ NODE_ENV: 'production' })).toBe(false);
    expect(Sentry.init).not.toHaveBeenCalled();

    expect(
      iniciarSentry({
        SENTRY_DSN: 'https://clave@o0.ingest.sentry.io/1',
        NODE_ENV: 'production',
        SENTRY_ENVIRONMENT: 'produccion',
        APP_VERSION: 'f00d',
      }),
    ).toBe(true);
    expect(Sentry.init).toHaveBeenCalledWith(
      expect.objectContaining({
        environment: 'produccion',
        release: 'f00d',
        sendDefaultPii: false,
      }),
    );
  });
});
