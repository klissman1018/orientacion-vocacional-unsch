import { type ConsoleMessage, expect, type Page, test } from '@playwright/test';

/**
 * Prueba de humo del frontend desplegado (T044; research R-09). Solo lectura: abre pantallas
 * públicas y nunca envía formularios. Corre con `playwright.humo.config.ts` contra `BASE_URL`.
 *
 * `ENTORNO` (obligatorio): `produccion`, `staging` o `local` (un `vite preview` con la API en el
 * mismo origen). Decide a qué host deben ir las peticiones a la API y si se ve el aviso de staging.
 */
const ENTORNOS = {
  produccion: 'https://api.impulsov.com',
  staging: 'https://api-staging.impulsov.com',
  local: null, // mismo origen que BASE_URL
} as const;

type NombreEntorno = keyof typeof ENTORNOS;

function entorno(): NombreEntorno {
  const valor = process.env.ENTORNO ?? '';
  if (!(valor in ENTORNOS)) {
    throw new Error(`ENTORNO debe ser produccion, staging o local (recibido: "${valor}").`);
  }
  return valor as NombreEntorno;
}

const ENTORNO = entorno();

/**
 * El SPA intenta recuperar la sesión al abrir (`POST /auth/refresh`); sin cookie, la API responde
 * 401 y Chromium lo anota como error de consola. Es lo esperado en el humo, que nunca inicia
 * sesión. Cualquier otro error (incluidas las violaciones de la CSP) hace fallar la prueba.
 */
function esperado(mensaje: ConsoleMessage): boolean {
  return (
    /status of 401/.test(mensaje.text()) && /\/api\/v1\/auth\/refresh$/.test(mensaje.location().url)
  );
}

/**
 * Registra errores de consola, excepciones, violaciones de la CSP (T066) y peticiones a la API de
 * la página. Se llama antes de `goto`.
 */
async function vigilar(page: Page) {
  const errores: string[] = [];
  const api: string[] = [];
  // Una violación de la CSP no siempre llega a la consola como error (por ejemplo, en modo
  // report-only o con ciertos recursos): se escucha el evento del documento directamente.
  await page.exposeFunction('__violacionCsp', (detalle: string) => errores.push(`CSP: ${detalle}`));
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (evento) => {
      const avisar = (window as unknown as { __violacionCsp: (d: string) => void }).__violacionCsp;
      const origen = evento.sourceFile ? ` en ${evento.sourceFile}:${evento.lineNumber}` : '';
      avisar(`${evento.effectiveDirective} bloqueó ${evento.blockedURI || 'inline'}${origen}`);
    });
  });
  page.on('console', (mensaje) => {
    if (mensaje.type() === 'error' && !esperado(mensaje)) errores.push(mensaje.text());
  });
  page.on('pageerror', (error) => errores.push(error.message));
  page.on('request', (peticion) => {
    const url = new URL(peticion.url());
    if (url.pathname.startsWith('/api/v1/')) api.push(url.origin);
  });
  return { errores, api };
}

test.describe(`Humo del frontend (${ENTORNO})`, () => {
  test('la página principal carga con un único h1 y el aviso según el entorno', async ({
    page,
  }) => {
    const { errores } = await vigilar(page);
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    const aviso = page.getByText('Entorno de pruebas: los datos no son reales');
    if (ENTORNO === 'staging') await expect(aviso).toBeVisible();
    else await expect(aviso).toHaveCount(0);
    expect(errores).toEqual([]);
  });

  test('/ingresar carga', async ({ page }) => {
    const { errores } = await vigilar(page);
    await page.goto('/ingresar');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('button', { name: /ingresar/i })).toBeVisible();
    expect(errores).toEqual([]);
  });

  test('el primer paso del registro carga sin errores y la API va al host esperado', async ({
    page,
    baseURL,
  }) => {
    const { errores, api } = await vigilar(page);
    await page.goto('/registro');
    await expect(page).toHaveURL(/\/registro\/rol$/);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    // Termina la recuperación de la sesión (la primera petición a la API).
    await page.waitForLoadState('networkidle');

    const hostEsperado = ENTORNOS[ENTORNO] ?? new URL(baseURL ?? '').origin;
    expect(api.length, 'el SPA debe haber llamado a la API').toBeGreaterThan(0);
    expect([...new Set(api)]).toEqual([hostEsperado]);
    expect(errores).toEqual([]);
  });
});
