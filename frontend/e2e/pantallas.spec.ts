import { expect, test } from '@playwright/test';
import {
  crearAdministradorDePrueba,
  ingresarDesdeLaPantalla,
  PASSWORD_E2E,
  sembrarPostulante,
} from './utilidades';
import { checkA11y } from './utils/a11y';

/**
 * Accesibilidad de las pantallas de contracts/ui-rutas.md que no recorren los demás flujos
 * (T160), y del foco en el primer error al enviar un formulario (FR-037).
 */
test.describe('Accesibilidad de las demás pantallas', () => {
  test('documentos legales y página no encontrada', async ({ page }) => {
    for (const [ruta, titulo] of [
      ['/legal/terminos', /términos/i],
      ['/legal/privacidad', /privacidad/i],
    ] as const) {
      await page.goto(ruta);
      await expect(page.getByRole('heading', { level: 1 })).toContainText(titulo);
      await checkA11y(page, ruta);
    }

    await page.goto('/no-existe');
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/no encontramos/i);
    await checkA11y(page, '404');
  });

  test('inicio del orientador', async ({ page }) => {
    const email = crearAdministradorDePrueba(PASSWORD_E2E, false, 'orientador');
    await page.goto('/ingresar');
    await ingresarDesdeLaPantalla(page, email);

    // Nunca aceptó los documentos: primero se le piden.
    await expect(page).toHaveURL(/\/aceptar-documentos/);
    await page.getByRole('checkbox', { name: /términos de uso/i }).check();
    await page.getByRole('checkbox', { name: /política de privacidad/i }).check();
    await page.getByRole('button', { name: /aceptar y continuar/i }).click();

    await expect(page).toHaveURL(/\/orientador$/);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await checkA11y(page, '/orientador');
  });

  test('cambio de contraseña voluntario desde Mi cuenta', async ({ page, baseURL }) => {
    const email = await sembrarPostulante(baseURL!, 'e2e-pantallas');
    await page.goto('/ingresar');
    await ingresarDesdeLaPantalla(page, email);
    await expect(page).toHaveURL(/\/inicio$/);

    await page.goto('/cambiar-contrasena');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Cambia tu contraseña');
    await checkA11y(page, '/cambiar-contrasena');
  });

  test('al enviar con errores, el foco va al primer campo con error', async ({ page }) => {
    await page.goto('/ingresar');
    await page.getByRole('button', { name: /^ingresar$/i }).click();
    await expect(page.getByLabel('Correo')).toBeFocused();
    await checkA11y(page, '/ingresar con errores');

    await page.goto('/registro/rol');
    await page.getByRole('radio', { name: /estoy por postular/i }).check();
    await page.getByRole('button', { name: /continuar/i }).click();
    await expect(page).toHaveURL(/\/registro\/cuenta$/);
    await page.getByRole('button', { name: /continuar/i }).click();
    await expect(page.getByLabel('Correo')).toBeFocused();
  });
});
