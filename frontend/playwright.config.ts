import { defineConfig, devices } from '@playwright/test';
import { entornoBackendE2E, PUERTO_API_E2E, PUERTO_PREVIEW_E2E } from './e2e/entorno';

const BASE_URL = process.env.E2E_BASE_URL ?? `http://localhost:${PUERTO_PREVIEW_E2E}`;

/**
 * E2E en un celular (Pixel 7, Chromium). Levanta la API compilada y el build de Vite con
 * `vite preview`, que reenvía /api a la API para mantener el mismo origen (research R-05).
 * Usan su propia base (`orientacion_e2e`, ver e2e/entorno.ts), que se prepara al empezar y se
 * vacía al terminar: nunca escriben en la base de desarrollo.
 */
export default defineConfig({
  testDir: './e2e',
  // La prueba de humo corre contra un despliegue, con playwright.humo.config.ts.
  testIgnore: 'humo.spec.ts',
  // La base E2E se prepara en el comando de la API (abajo) y se vacía al terminar.
  globalTeardown: './e2e/limpiar-bd.ts',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: [['html', { open: 'never' }], ['list']],
  use: {
    baseURL: BASE_URL,
    locale: 'es-PE',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'Pixel 7', use: { ...devices['Pixel 7'] } }],
  webServer: [
    {
      command: 'npx tsx frontend/e2e/preparar-bd-cli.ts && npm run start:prod -w backend',
      cwd: '..',
      env: entornoBackendE2E() as Record<string, string>,
      url: `http://localhost:${PUERTO_API_E2E}/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    {
      command: `npm run preview -- --port ${PUERTO_PREVIEW_E2E}`,
      env: { ...process.env, API_PROXY_TARGET: `http://localhost:${PUERTO_API_E2E}` } as Record<
        string,
        string
      >,
      url: BASE_URL,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
});
