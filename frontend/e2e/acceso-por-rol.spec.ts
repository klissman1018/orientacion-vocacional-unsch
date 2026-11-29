import { expect, request, test } from '@playwright/test';
import {
  ingresarDesdeLaPantalla,
  PASSWORD_E2E,
  sembrarPostulante,
  sinViolacionesGraves,
} from './utilidades';

test.describe('Acceso restringido por rol', () => {
  let email: string;

  test.beforeAll(async ({ baseURL }) => {
    email = await sembrarPostulante(baseURL!, 'e2e-rbac');
  });

  test('un postulante no entra a la administración, ni en la pantalla ni en la API', async ({
    page,
    baseURL,
  }) => {
    await page.goto('/ingresar');
    await ingresarDesdeLaPantalla(page, email);
    await expect(page).toHaveURL(/\/inicio$/);

    await page.goto('/admin/usuarios');
    await expect(page).toHaveURL(/\/sin-permiso$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'No tienes permiso para ver esta página.',
    );
    await sinViolacionesGraves(page, '/sin-permiso');

    await page.getByRole('link', { name: 'Ir a mi inicio' }).click();
    await expect(page).toHaveURL(/\/inicio$/);

    // La API también lo rechaza (la autorización real es del servidor, research R-07).
    const api = await request.newContext({ baseURL });
    try {
      const login = await api.post('/api/v1/auth/login', {
        data: { email, password: PASSWORD_E2E },
      });
      expect(login.status()).toBe(200);
      const { accessToken } = (await login.json()) as { accessToken: string };
      const respuesta = await api.get('/api/v1/admin/usuarios', {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      // `GET /admin/usuarios` llega con US5 (T139): hasta entonces no existe (404). En ambos
      // casos el postulante no recibe datos; la matriz de rbac.e2e-spec exige 403 en cuanto exista.
      expect([403, 404]).toContain(respuesta.status());
      expect(await respuesta.text()).not.toContain('@');
    } finally {
      await api.dispose();
    }
  });

  test('un visitante que abre /perfil ingresa y vuelve a /perfil', async ({ page }) => {
    await page.goto('/perfil');
    await expect(page).toHaveURL(/\/ingresar\?volver=%2Fperfil$/);

    await ingresarDesdeLaPantalla(page, email);
    await expect(page).toHaveURL(/\/perfil$/);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });

  test('con sesión iniciada, / lleva al inicio de su rol', async ({ page }) => {
    await page.goto('/ingresar');
    await ingresarDesdeLaPantalla(page, email);
    await expect(page).toHaveURL(/\/inicio$/);

    await page.goto('/');
    await expect(page).toHaveURL(/\/inicio$/);
  });
});
