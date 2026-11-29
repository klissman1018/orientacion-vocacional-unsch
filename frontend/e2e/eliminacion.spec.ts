import { expect, request, test } from '@playwright/test';
import {
  ANIO,
  ingresarDesdeLaPantalla,
  PASSWORD_E2E as PASSWORD,
  sembrarPostulante,
  sinViolacionesGraves,
} from './utilidades';

/**
 * US6 en el celular: pedir la eliminación desde "Mi cuenta", despedirse, volver a ingresar dentro
 * del plazo y cancelarla (quickstart §3, fila 13). La anonimización al vencer el plazo la cubren
 * las pruebas de integración del worker.
 */
test.describe('Eliminación de la cuenta (celular)', () => {
  test('la pide desde Mi cuenta, se despide, y al volver a ingresar la cancela', async ({
    page,
    baseURL,
  }) => {
    const email = await sembrarPostulante(baseURL!, 'e2e-eliminacion');
    await page.goto('/ingresar');
    await ingresarDesdeLaPantalla(page, email, PASSWORD);
    await expect(page).toHaveURL(/\/inicio$/);

    // Mi cuenta: zona aparte con un botón neutro.
    await page.getByRole('link', { name: 'Cuenta' }).click();
    const zona = page.getByRole('region', { name: 'Eliminar mi cuenta' });
    await zona.getByRole('link', { name: /eliminar mi cuenta/i }).click();

    await expect(page).toHaveURL(/\/cuenta\/eliminar$/);
    await expect(page.getByText(/tienes 7 días para arrepentirte/i)).toBeVisible();
    await sinViolacionesGraves(page, '/cuenta/eliminar');

    // Contraseña incorrecta: se marca el campo y la cuenta sigue igual.
    await page.getByLabel('Tu contraseña').fill('otraclave9');
    await page.getByRole('button', { name: /^eliminar mi cuenta$/i }).click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /sí, eliminar mi cuenta/i })
      .click();
    await expect(page.getByText('La contraseña actual no es correcta.')).toBeVisible();

    // Con la correcta y confirmando: despedida con la fecha.
    await page.getByLabel('Tu contraseña').fill(PASSWORD);
    await page.getByRole('button', { name: /^eliminar mi cuenta$/i }).click();
    const dialogo = page.getByRole('dialog');
    await expect(dialogo.getByText(/¿seguro que quieres eliminar tu cuenta\?/i)).toBeVisible();
    await sinViolacionesGraves(page, 'confirmación de la eliminación');
    await dialogo.getByRole('button', { name: /sí, eliminar mi cuenta/i }).click();

    const despedida = page.getByRole('heading', { level: 1 });
    await expect(despedida).toContainText('Tu cuenta se eliminará el');
    await expect(despedida).toContainText(String(ANIO));
    await sinViolacionesGraves(page, 'despedida');
    await page.getByRole('button', { name: /ir al inicio/i }).click();
    await expect(page).toHaveURL(/\/$/);

    // Las sesiones se cerraron: recargar una ruta protegida pide ingresar.
    await page.goto('/inicio');
    await expect(page).toHaveURL(/\/ingresar\?volver=%2Finicio$/);

    // El correo sigue reservado durante el plazo.
    const api = await request.newContext({ baseURL });
    try {
      const registro = await api.post('/api/v1/auth/registro', {
        data: {
          rol: 'postulante',
          email,
          password: 'otraClave2026',
          anioNacimiento: ANIO - 20,
          consentimientos: { terminosVersion: 1, privacidadVersion: 1 },
        },
      });
      expect(registro.status()).toBe(409);
      expect(((await registro.json()) as { code: string }).code).toBe('eliminacion_en_curso');
    } finally {
      await api.dispose();
    }

    // Dentro del plazo, al ingresar se le ofrece cancelar la eliminación.
    await page.goto('/ingresar');
    await ingresarDesdeLaPantalla(page, email, PASSWORD);
    await expect(page).toHaveURL(/\/cancelar-eliminacion$/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText(
      'Tu cuenta se eliminará el',
    );
    await sinViolacionesGraves(page, '/cancelar-eliminacion');

    // Con el token restringido no se puede usar el resto de la app.
    await page.goto('/perfil');
    await expect(page).not.toHaveURL(/\/perfil$/);

    await page.goto('/ingresar');
    await ingresarDesdeLaPantalla(page, email, PASSWORD);
    await expect(page).toHaveURL(/\/cancelar-eliminacion$/);
    await page.getByRole('button', { name: /cancelar la eliminación/i }).click();

    // La cuenta vuelve intacta, con una sesión normal que sobrevive a recargar.
    await expect(page).toHaveURL(/\/inicio$/);
    await expect(page.getByRole('heading', { level: 1, name: /¡hola/i })).toBeVisible();
    await page.reload();
    await expect(page).toHaveURL(/\/inicio$/);
    await page.getByRole('link', { name: 'Cuenta' }).click();
    await expect(page.getByText(email)).toBeVisible();
  });

  test('"Salir" en la pantalla de cancelación no cancela la eliminación', async ({
    page,
    baseURL,
  }) => {
    const email = await sembrarPostulante(baseURL!, 'e2e-eliminacion-salir');
    await page.goto('/ingresar');
    await ingresarDesdeLaPantalla(page, email, PASSWORD);
    await expect(page).toHaveURL(/\/inicio$/);

    await page.goto('/cuenta/eliminar');
    await page.getByLabel('Tu contraseña').fill(PASSWORD);
    await page.getByRole('button', { name: /^eliminar mi cuenta$/i }).click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /sí, eliminar mi cuenta/i })
      .click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Tu cuenta se eliminará');

    await page.goto('/ingresar');
    await ingresarDesdeLaPantalla(page, email, PASSWORD);
    await expect(page).toHaveURL(/\/cancelar-eliminacion$/);
    await page.getByRole('button', { name: /^salir$/i }).click();
    await expect(page).toHaveURL(/\/ingresar$/);

    // Sigue pendiente: al volver a ingresar se ofrece otra vez la cancelación.
    await ingresarDesdeLaPantalla(page, email, PASSWORD);
    await expect(page).toHaveURL(/\/cancelar-eliminacion$/);
  });
});
