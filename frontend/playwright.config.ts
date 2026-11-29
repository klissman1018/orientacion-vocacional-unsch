import { defineConfig, devices } from '@playwright/test';

const PUERTO_PREVIEW = 4173;
const BASE_URL = process.env.E2E_BASE_URL ?? `http://localhost:${PUERTO_PREVIEW}`;

/**
 * E2E en un celular (Pixel 7, Chromium). Levanta la API compilada y el build de Vite con
 * `vite preview`, que reenvía /api a la API para mantener el mismo origen (research R-05).
 */
export default defineConfig({
  testDir: './e2e',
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
      command: 'npm run start:prod -w backend',
      cwd: '..',
      url: 'http://localhost:3000/health',
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    {
      command: `npm run preview -- --port ${PUERTO_PREVIEW}`,
      url: BASE_URL,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
});
