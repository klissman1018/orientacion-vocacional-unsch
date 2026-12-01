import { defineConfig, devices } from '@playwright/test';

/**
 * Prueba de humo contra un frontend ya desplegado (T044; research R-09). Sin `webServer`: la
 * aplicación ya está en `BASE_URL` (https://staging.impulsov.com o https://impulsov.com).
 *
 *   BASE_URL=https://staging.impulsov.com ENTORNO=staging npx playwright test -c playwright.humo.config.ts
 */
const BASE_URL = process.env.BASE_URL;
if (!BASE_URL) throw new Error('Falta BASE_URL (el frontend desplegado).');

export default defineConfig({
  testDir: './e2e',
  testMatch: 'humo.spec.ts',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  // Un reintento ante un fallo transitorio de red; un fallo real se repite.
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: BASE_URL,
    locale: 'es-PE',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'Pixel 7', use: { ...devices['Pixel 7'] } }],
});
