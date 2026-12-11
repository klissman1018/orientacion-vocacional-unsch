// @vitest-environment node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { cabecerasGenerales } from '../../../vite.config';

// Cabeceras de seguridad del frontend (T066, contracts/borde-cloudflare.md §6). Workers las sirve
// desde public/_headers; vite preview, las mismas (vite.config.ts), para que las E2E prueben la CSP.
const texto = readFileSync(resolve(__dirname, '../../../public/_headers'), 'utf8');
const cabeceras = cabecerasGenerales(texto);

/** Directivas de la CSP: `{ 'script-src': ["'self'"], … }`. */
function directivas(csp: string): Record<string, string[]> {
  return Object.fromEntries(
    csp
      .split(';')
      .map((d) => d.trim().split(/\s+/))
      .filter((partes) => partes[0])
      .map(([nombre, ...valores]) => [nombre, valores]),
  );
}

describe('public/_headers', () => {
  it('conserva /assets/* como immutable (T057)', () => {
    expect(texto).toMatch(
      /^\/assets\/\*\n {2}Cache-Control: public, max-age=31536000, immutable$/m,
    );
  });

  it('pone en todas las rutas las cabeceras de seguridad del contrato', () => {
    expect(cabeceras).toMatchObject({
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
      'X-Content-Type-Options': 'nosniff',
    });
    expect(cabeceras['Cache-Control']).toBeUndefined();
  });

  it('la CSP solo permite scripts y estilos propios, sin unsafe-inline ni unsafe-eval', () => {
    const csp = directivas(cabeceras['Content-Security-Policy']);
    expect(csp['default-src']).toEqual(["'self'"]);
    expect(csp['script-src']).toEqual(["'self'"]);
    expect(csp['style-src']).toEqual(["'self'"]);
    expect(csp['frame-ancestors']).toEqual(["'none'"]);
    expect(csp['base-uri']).toEqual(["'self'"]);
    expect(csp['form-action']).toEqual(["'self'"]);
    expect(JSON.stringify(csp)).not.toMatch(/unsafe/);
  });

  it('connect-src admite las dos APIs del frontend y Sentry', () => {
    const csp = directivas(cabeceras['Content-Security-Policy']);
    expect(csp['connect-src']).toEqual([
      "'self'",
      'https://api.impulsov.com',
      'https://api-staging.impulsov.com',
      'https://*.ingest.sentry.io',
    ]);
  });
});

describe('cabecerasGenerales', () => {
  it('toma solo el bloque /* e ignora comentarios y líneas vacías', () => {
    const ejemplo = '# comentario\n/assets/*\n  A: 1\n\n/*\n  B: 2\n  C: x: y\n/otra\n  D: 3\n';
    expect(cabecerasGenerales(ejemplo)).toEqual({ B: '2', C: 'x: y' });
  });
});
