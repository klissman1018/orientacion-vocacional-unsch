import type { OpenAPIObject } from '@nestjs/swagger';
import { completarErrores } from './openapi-errores';

function documento(): OpenAPIObject {
  return {
    openapi: '3.0.0',
    info: { title: 'x', version: '1' },
    paths: {
      '/health': { get: { responses: { '200': { description: 'ok' } } } },
      '/api/v1/auth/login': {
        post: {
          requestBody: { content: {} },
          responses: {
            '200': { description: 'ok' },
            '401': { description: 'credenciales_invalidas' },
          },
        },
      },
      '/api/v1/perfil': {
        get: {
          security: [{ bearer: [] }],
          responses: {
            '200': { description: 'ok' },
            '403': { description: 'sin_permiso (orientador y administrador no tienen perfil)' },
          },
        },
      },
    },
  };
}

const PROBLEMA = {
  'application/problem+json': { schema: { $ref: '#/components/schemas/ProblemaDto' } },
};

describe('completarErrores', () => {
  const doc = completarErrores(documento());
  const login = doc.paths['/api/v1/auth/login'].post!;
  const perfil = doc.paths['/api/v1/perfil'].get!;

  it('toda respuesta de error usa Problem Details', () => {
    for (const op of [login, perfil]) {
      for (const [status, r] of Object.entries(op.responses)) {
        if (Number(status) >= 400) expect(r).toMatchObject({ content: PROBLEMA });
      }
    }
    expect(login.responses['200']).not.toHaveProperty('content');
  });

  it('agrega 429 y 500 a todas las rutas de la API y 400 a las que reciben cuerpo', () => {
    expect(Object.keys(login.responses).sort()).toEqual(['200', '400', '401', '429', '500']);
    expect(perfil.responses).not.toHaveProperty('400');
  });

  it('las rutas autenticadas documentan 401, 403 y 503 sin perder la descripción propia', () => {
    expect(Object.keys(perfil.responses).sort()).toEqual([
      '200',
      '401',
      '403',
      '429',
      '500',
      '503',
    ]);
    expect((perfil.responses['403'] as { description: string }).description).toMatch(
      /^sin_permiso \(orientador.*consentimiento_requerido/,
    );
    // Una ruta pública conserva su 401 propio, sin los códigos de sesión.
    expect((login.responses['401'] as { description: string }).description).toBe(
      'credenciales_invalidas',
    );
  });

  it('no toca /health y es idempotente', () => {
    expect(doc.paths['/health'].get!.responses).toEqual({ '200': { description: 'ok' } });
    const otra = completarErrores(structuredClone(doc));
    expect(otra).toEqual(doc);
  });
});
