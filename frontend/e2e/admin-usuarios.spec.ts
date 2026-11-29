import { expect, type Page, request, test } from '@playwright/test';
import { crearAdministradorDePrueba, ingresarDesdeLaPantalla } from './utilidades';
import { checkA11y } from './utils/a11y';

const TEMPORAL = 'Temporal2026';
const NUEVA = 'AdminNueva2026';

/**
 * El personal creado por un administrador (y el administrador inicial) todavía no aceptó los
 * términos ni la política: la app los pide antes de entrar (contracts/ui-rutas.md).
 */
async function aceptarDocumentos(page: Page) {
  await expect(page).toHaveURL(/\/aceptar-documentos/);
  // Nunca aceptó ninguna versión: es una bienvenida, no un aviso de cambios.
  await expect(page.getByRole('heading', { level: 1 })).toContainText(
    'Antes de empezar, lee y acepta',
  );
  await expect(page.getByText(/actualizamos nuestras reglas/i)).toHaveCount(0);
  await checkA11y(page, '/aceptar-documentos');
  await page.getByRole('checkbox', { name: /términos de uso/i }).check();
  await page.getByRole('checkbox', { name: /política de privacidad/i }).check();
  await page.getByRole('button', { name: /aceptar y continuar/i }).click();
}

test.describe('Gestión de usuarios por el administrador (celular)', () => {
  test('cambia la contraseña obligatoria, crea un orientador, lo busca, lo suspende y lo reactiva', async ({
    page,
    baseURL,
  }) => {
    const email = crearAdministradorDePrueba(TEMPORAL);
    await page.goto('/ingresar');
    await ingresarDesdeLaPantalla(page, email, TEMPORAL);

    // Primer ingreso: cambio de contraseña obligatorio, sin navegación.
    await expect(page).toHaveURL(/\/cambiar-contrasena$/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText(
      'Por seguridad, cambia tu contraseña',
    );
    await checkA11y(page, '/cambiar-contrasena (obligatorio)');
    await page.getByLabel('Contraseña que te dieron').fill(TEMPORAL);
    await page.getByLabel('Contraseña nueva').fill(NUEVA);
    await page.getByRole('button', { name: /^guardar$/i }).click();
    await aceptarDocumentos(page);
    await expect(page).toHaveURL(/\/admin\/usuarios$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Usuarios' })).toBeVisible();
    await checkA11y(page, '/admin/usuarios');

    // Crear un orientador.
    await page.getByRole('link', { name: /crear cuenta/i }).click();
    await expect(page).toHaveURL(/\/admin\/usuarios\/nuevo$/);
    await checkA11y(page, '/admin/usuarios/nuevo');
    const correoOrientador = `e2e-orientador-${Date.now()}@prueba.local`;
    await page.getByRole('radio', { name: /orientador/i }).check();
    await page.getByLabel('Correo').fill(correoOrientador);
    await page.getByLabel('Nombres').fill('María');
    await page.getByLabel('Apellidos').fill('Gálvez');
    await page.getByLabel('Contraseña temporal', { exact: true }).fill(TEMPORAL);
    await page.getByRole('button', { name: /crear cuenta/i }).click();

    await expect(page).toHaveURL(/\/admin\/usuarios(\?.*)?$/);
    await expect(page.getByRole('status').filter({ hasText: /creamos la cuenta/i })).toBeVisible();

    // Buscarlo y suspenderlo.
    await page.getByLabel('Buscar por correo o nombre').fill(correoOrientador);
    const fila = page.getByRole('row').filter({ hasText: correoOrientador });
    await expect(fila).toHaveCount(1);
    await expect(fila).toContainText('Activa');
    await fila.getByRole('button', { name: /suspender/i }).click();
    const confirmar = page.getByRole('dialog', { name: /suspender/i });
    await checkA11y(page, 'diálogo de suspensión');
    await confirmar.getByRole('button', { name: /sí, suspender/i }).click();
    await expect(fila).toContainText('Suspendida');

    const api = await request.newContext({ baseURL });
    try {
      const ingresar = () =>
        api.post('/api/v1/auth/login', { data: { email: correoOrientador, password: TEMPORAL } });
      expect((await ingresar()).status()).toBe(403);

      await fila.getByRole('button', { name: /reactivar/i }).click();
      await page
        .getByRole('dialog', { name: /reactivar/i })
        .getByRole('button', { name: /sí, reactivar/i })
        .click();
      await expect(fila).toContainText('Activa');
      expect((await ingresar()).status()).toBe(200);
    } finally {
      await api.dispose();
    }
  });
});

test.describe('Gestión de usuarios por el administrador (PC)', () => {
  test.use({ viewport: { width: 1366, height: 820 }, isMobile: false, hasTouch: false });

  test('en pantallas anchas la lista es una tabla y no hay desplazamiento horizontal', async ({
    page,
  }) => {
    const email = crearAdministradorDePrueba(NUEVA, false);
    await page.goto('/ingresar');
    await ingresarDesdeLaPantalla(page, email, NUEVA);
    await aceptarDocumentos(page);
    await expect(page).toHaveURL(/\/admin\/usuarios$/);

    for (const columna of ['Persona', 'Rol', 'Estado', 'Último acceso', 'Acciones']) {
      await expect(page.getByRole('columnheader', { name: columna })).toBeVisible();
    }
    const desborda = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(desborda).toBe(false);
    await checkA11y(page, '/admin/usuarios en PC');
  });
});
