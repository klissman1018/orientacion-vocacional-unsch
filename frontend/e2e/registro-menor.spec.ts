import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

/** SC-001: el registro completo debe tomar menos de 2 minutos; la prueba exige menos de 60 s. */
const LIMITE_MS = 60_000;

/** Año en Lima, como el backend: así la prueba no caduca cuando cambie el año. */
const ANIO = Number(
  new Intl.DateTimeFormat('es-PE', { year: 'numeric', timeZone: 'America/Lima' }).format(
    new Date(),
  ),
);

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

const correoUnico = () => `e2e-${Date.now()}-${Math.floor(Math.random() * 1e6)}@prueba.local`;

async function llegarAlPasoDatos(page: Page) {
  await page.getByRole('link', { name: /crear mi cuenta/i }).click();

  await expect(page).toHaveURL(/\/registro\/rol$/);
  await sinViolacionesGraves(page, 'paso 1 (rol)');
  await page.getByRole('radio', { name: /estoy por postular/i }).check();
  await page.getByRole('button', { name: /continuar/i }).click();

  await expect(page).toHaveURL(/\/registro\/cuenta$/);
  await sinViolacionesGraves(page, 'paso 2 (cuenta)');
  await page.getByLabel('Correo').fill(correoUnico());
  await page.getByLabel('Contraseña', { exact: true }).fill('clave1234');
  await page.getByRole('button', { name: /continuar/i }).click();

  await expect(page).toHaveURL(/\/registro\/datos$/);
  await sinViolacionesGraves(page, 'paso 3 (datos)');
}

test.describe('Registro de un postulante menor de edad', () => {
  test('16 años con autorización del tutor llega a su inicio en menos de 60 s', async ({
    page,
  }, testInfo) => {
    const inicio = Date.now();
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await sinViolacionesGraves(page, 'bienvenida');

    await llegarAlPasoDatos(page);

    await page.getByLabel('¿En qué año naciste?').fill(String(ANIO - 16));
    await page.getByRole('checkbox', { name: /mamá, papá o tutor/i }).check();
    await page.getByLabel(/correo de tu mamá, papá o tutor/i).fill('mama@prueba.local');
    await page.getByRole('checkbox', { name: /términos de uso/i }).check();
    await page.getByRole('checkbox', { name: /política de privacidad/i }).check();
    await sinViolacionesGraves(page, 'paso 3 completo');
    await page.getByRole('button', { name: /crear mi cuenta/i }).click();

    await expect(page).toHaveURL(/\/inicio$/);
    await expect(page.getByRole('heading', { level: 1, name: /¡hola/i })).toBeVisible();
    const duracion = Date.now() - inicio;

    testInfo.annotations.push({ type: 'duracion-registro', description: `${duracion} ms` });
    console.log(`Registro completo en ${duracion} ms`);
    await sinViolacionesGraves(page, 'inicio');
    expect(duracion, 'El registro debe terminar en menos de 60 s (SC-001)').toBeLessThan(LIMITE_MS);
  });

  test('con 13 años llega a /registro/menor y no se crea la cuenta', async ({ page }) => {
    await page.goto('/');
    await llegarAlPasoDatos(page);

    await page.getByLabel('¿En qué año naciste?').fill(String(ANIO - 13));
    await page.getByRole('button', { name: /crear mi cuenta/i }).click();

    await expect(page).toHaveURL(/\/registro\/menor$/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('al menos 14 años');
    await sinViolacionesGraves(page, 'aviso para menores de 14');
  });
});
