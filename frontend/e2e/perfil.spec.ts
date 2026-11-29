import { expect, test } from '@playwright/test';
import { ingresarDesdeLaPantalla, sembrarPostulante, sinViolacionesGraves } from './utilidades';

test.describe('Completar y editar el perfil', () => {
  test('guardar solo los nombres, volver y ver a Wari saludar con el nombre; luego pasar a estudiante', async ({
    page,
    baseURL,
  }) => {
    const email = await sembrarPostulante(baseURL!, 'e2e-perfil');
    await page.goto('/ingresar');
    await ingresarDesdeLaPantalla(page, email);
    await expect(page).toHaveURL(/\/inicio$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('¡Hola!');

    // La tarjeta de avance lleva al perfil.
    await page.getByRole('link', { name: /completar mi perfil/i }).click();
    await expect(page).toHaveURL(/\/perfil$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Mi perfil' })).toBeVisible();
    await sinViolacionesGraves(page, '/perfil');

    // Guardado parcial: solo "Sobre ti".
    const sobreTi = page.getByRole('region', { name: 'Sobre ti' });
    await sobreTi.getByLabel('Nombres').fill('Klissman');
    await sobreTi.getByRole('button', { name: 'Guardar' }).click();
    await expect(sobreTi.getByText('Guardado')).toBeVisible();
    await expect(page.getByRole('progressbar', { name: /avance de tu perfil/i })).toHaveAttribute(
      'aria-valuenow',
      '25',
    );

    // Al volver al inicio, Wari usa el nombre del perfil.
    await page.getByRole('link', { name: 'Inicio', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('¡Hola, Klissman!');

    // Se conserva al recargar.
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('¡Hola, Klissman!');
    await page.getByRole('link', { name: 'Perfil', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Sobre ti' }).getByLabel('Nombres')).toHaveValue(
      'Klissman',
    );

    // Postulante → estudiante, sin aprobación.
    await page.getByRole('button', { name: /ya ingresé, ahora soy estudiante/i }).click();
    const dialogo = page.getByRole('dialog', { name: /ahora soy estudiante/i });
    await expect(dialogo).toBeVisible();
    await dialogo.getByLabel('Carrera').selectOption({ index: 1 });
    await dialogo.getByLabel('Ciclo').fill('1');
    await sinViolacionesGraves(page, 'diálogo para pasar a estudiante');
    await dialogo.getByRole('button', { name: /confirmar/i }).click();

    await expect(dialogo.getByText(/ya eres estudiante/i)).toBeVisible();
    await dialogo.getByRole('button', { name: /ver mi perfil/i }).click();
    await expect(page.getByRole('region', { name: 'Tu carrera' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Tu colegio' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /ahora soy estudiante/i })).toHaveCount(0);
  });
});
