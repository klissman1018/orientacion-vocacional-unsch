import { expect, test } from '@playwright/test';
import {
  ingresarDesdeLaPantalla,
  PASSWORD_E2E as PASSWORD,
  sembrarPostulante,
  sinViolacionesGraves,
} from './utilidades';

test.describe('Inicio y cierre de sesión', () => {
  let email: string;

  test.beforeAll(async ({ baseURL }) => {
    email = await sembrarPostulante(baseURL!, 'e2e-sesion');
  });

  test('ingresar, recargar sin perder la sesión y cerrarla desde /cuenta', async ({ page }) => {
    await page.goto('/ingresar');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await sinViolacionesGraves(page, '/ingresar');

    await ingresarDesdeLaPantalla(page, email, PASSWORD);

    await expect(page).toHaveURL(/\/inicio$/);
    await expect(page.getByRole('heading', { level: 1, name: /¡hola/i })).toBeVisible();

    // Al recargar, la sesión se recupera con la cookie del refresh, sin pedir la contraseña.
    await page.reload();
    await expect(page).toHaveURL(/\/inicio$/);
    await expect(page.getByRole('heading', { level: 1, name: /¡hola/i })).toBeVisible();

    await page.getByRole('link', { name: 'Cuenta' }).click();
    await expect(page).toHaveURL(/\/cuenta$/);
    await expect(page.getByText(email)).toBeVisible();
    await sinViolacionesGraves(page, '/cuenta');

    await page.getByRole('button', { name: /cerrar sesión/i }).click();
    await expect(page).toHaveURL(/\/ingresar$/);

    // El botón atrás no muestra datos privados: la ruta protegida vuelve a pedir el ingreso.
    await page.goBack();
    await expect(page).toHaveURL(/\/ingresar/);
    await expect(page.getByText(email)).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 1, name: /¡hola/i })).toHaveCount(0);

    // Y recargar tampoco recupera la sesión: el refresh quedó revocado.
    await page.goto('/inicio');
    await expect(page).toHaveURL(/\/ingresar\?volver=%2Finicio$/);
  });

  test('credenciales incorrectas muestran un mensaje genérico', async ({ page }) => {
    await page.goto('/ingresar');
    await ingresarDesdeLaPantalla(page, email, 'otraclave9');

    await expect(page.getByRole('alert')).toContainText('El correo o la contraseña no coinciden');
    await expect(page).toHaveURL(/\/ingresar$/);
  });
});
