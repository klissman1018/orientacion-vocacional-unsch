import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, request, test } from '@playwright/test';

const ANIO = Number(
  new Intl.DateTimeFormat('es-PE', { year: 'numeric', timeZone: 'America/Lima' }).format(
    new Date(),
  ),
);
const PASSWORD = 'clave1234';

async function sinViolacionesGraves(page: Page, pantalla: string) {
  const resultado = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const graves = resultado.violations.filter(
    (v) => v.impact === 'serious' || v.impact === 'critical',
  );
  expect(
    graves.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`),
    `Violaciones de accesibilidad en ${pantalla}`,
  ).toEqual([]);
}

/**
 * Siembra un postulante adulto con la API de registro (el seed solo crea al administrador, que
 * debe cambiar su contraseña). La sesión que abre el registro se descarta: la prueba ingresa
 * desde la pantalla.
 */
async function sembrarPostulante(baseURL: string): Promise<string> {
  const email = `e2e-sesion-${Date.now()}-${Math.floor(Math.random() * 1e6)}@prueba.local`;
  const api = await request.newContext({ baseURL });
  try {
    const vigentes = await api.get('/api/v1/documentos-legales/vigentes');
    expect(vigentes.ok()).toBe(true);
    const { terminos, privacidad } = (await vigentes.json()) as {
      terminos: { version: number };
      privacidad: { version: number };
    };
    const registro = await api.post('/api/v1/auth/registro', {
      data: {
        rol: 'postulante',
        email,
        password: PASSWORD,
        anioNacimiento: ANIO - 20,
        consentimientos: {
          terminosVersion: terminos.version,
          privacidadVersion: privacidad.version,
        },
      },
    });
    expect(registro.status(), await registro.text()).toBe(201);
  } finally {
    await api.dispose();
  }
  return email;
}

test.describe('Inicio y cierre de sesión', () => {
  let email: string;

  test.beforeAll(async ({ baseURL }) => {
    email = await sembrarPostulante(baseURL!);
  });

  test('ingresar, recargar sin perder la sesión y cerrarla desde /cuenta', async ({ page }) => {
    await page.goto('/ingresar');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await sinViolacionesGraves(page, '/ingresar');

    await page.getByLabel('Correo').fill(email);
    await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD);
    await page.getByRole('button', { name: /^ingresar$/i }).click();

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
    await page.getByLabel('Correo').fill(email);
    await page.getByLabel('Contraseña', { exact: true }).fill('otraclave9');
    await page.getByRole('button', { name: /^ingresar$/i }).click();

    await expect(page.getByRole('alert')).toContainText('El correo o la contraseña no coinciden');
    await expect(page).toHaveURL(/\/ingresar$/);
  });
});
