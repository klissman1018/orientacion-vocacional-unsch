import { expect, type Page, test } from '@playwright/test';
import { ingresarDesdeLaPantalla, sembrarPostulante } from './utilidades';
import { checkA11y } from './utils/a11y';

/** Carpeta opcional para guardar capturas de cada pantalla (revisión visual y video). */
const CAPTURAS = process.env.E2E_CAPTURAS;

async function capturar(page: Page, nombre: string) {
  if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/${nombre}.png`, fullPage: true });
}

/** Responde las 6 actividades de la página con el valor de cada una. */
async function responderPagina(page: Page, opciones: string[]) {
  const grupos = page.getByRole('group');
  await expect(grupos).toHaveCount(6);
  for (let i = 0; i < 6; i++) {
    await grupos.nth(i).getByRole('radio', { name: opciones[i]!, exact: true }).check();
  }
}

// Perfil social: en cada página (R, I, A, S, E, C) le encanta lo social.
const SOCIAL = [
  'No me gusta nada',
  'Me da igual',
  'Me gusta',
  'Me encanta',
  'No me gusta',
  'No me gusta nada',
];
// Perfil realista-investigador.
const REALISTA = [
  'Me encanta',
  'Me gusta',
  'No me gusta nada',
  'No me gusta nada',
  'No me gusta',
  'Me da igual',
];

test.describe('Test vocacional RIASEC (F05b)', () => {
  test('inicio → test de 42 actividades → resultado → perfil → repetir', async ({
    page,
    baseURL,
  }) => {
    const email = await sembrarPostulante(baseURL!, 'e2e-test');
    await page.goto('/ingresar');
    await ingresarDesdeLaPantalla(page, email);
    await expect(page).toHaveURL(/\/inicio$/);

    // La tarjeta "Muy pronto" ya no está: ahora invita al test.
    await expect(page.getByText(/muy pronto/i)).toHaveCount(0);
    const tarjeta = page.getByRole('region', { name: 'Descubre tus intereses' });
    await expect(tarjeta).toBeVisible();
    await capturar(page, '01-inicio');
    await tarjeta.getByRole('link', { name: 'Hacer el test' }).click();

    // Introducción con el aviso orientativo.
    await expect(page).toHaveURL(/\/test$/);
    await expect(page.getByText(/orientativo, no es un diagnóstico/)).toBeVisible();
    await checkA11y(page, '/test (introducción)');
    await capturar(page, '02-intro');
    await page.getByRole('button', { name: 'Empezar el test' }).click();

    // Página 1: no deja avanzar incompleta.
    await expect(page.getByRole('progressbar', { name: 'Avance del test' })).toHaveAttribute(
      'aria-valuetext',
      'Paso 1 de 7',
    );
    await page.getByRole('button', { name: 'Siguiente' }).click();
    await expect(page.getByText('Te faltan responder 6 actividades de esta página.')).toBeVisible();
    await checkA11y(page, '/test (página con errores)');

    for (let pagina = 1; pagina <= 7; pagina++) {
      await responderPagina(page, SOCIAL);
      if (pagina === 1) {
        await checkA11y(page, '/test (página 1 respondida)');
        await capturar(page, '03-pagina-1');
        // Recargar conserva lo respondido (sessionStorage).
        await page.reload();
        await page.getByRole('button', { name: 'Continuar (6 de 42)' }).click();
        await expect(page.getByRole('progressbar')).toHaveAttribute(
          'aria-valuetext',
          'Paso 2 de 7',
        );
        await page.getByRole('button', { name: 'Atrás' }).click();
        await expect(page.getByRole('progressbar')).toHaveAttribute(
          'aria-valuetext',
          'Paso 1 de 7',
        );
      }
      await page
        .getByRole('button', { name: pagina < 7 ? 'Siguiente' : 'Ver mi resultado' })
        .click();
    }

    // Resultado.
    await expect(page).toHaveURL(/\/test\/resultado$/);
    await expect(page.getByLabel(/^SAI:/)).toBeVisible();
    const tabla = page.getByRole('table', { name: 'Tus intereses, de 0 a 100' });
    await expect(tabla.getByRole('row')).toHaveCount(7);
    await expect(page.getByRole('heading', { name: /carreras que se parecen/i })).toBeVisible();
    await expect(page.getByText(/Educación/).first()).toBeVisible();
    await expect(page.getByText(/orientativo, no es un diagnóstico/)).toBeVisible();
    await checkA11y(page, '/test/resultado');
    await capturar(page, '04-resultado');
    // Las respuestas ya no están en el navegador.
    expect(
      await page.evaluate(() => sessionStorage.getItem('ruta-wari:test-vocacional')),
    ).toBeNull();

    // Perfil e inicio muestran el código.
    await page.getByRole('link', { name: 'Perfil', exact: true }).click();
    const enPerfil = page.getByRole('region', { name: 'Tu test vocacional' });
    await expect(enPerfil).toContainText('SAI');
    await checkA11y(page, '/perfil con resultado');
    await page.getByRole('link', { name: 'Inicio', exact: true }).click();
    const enInicio = page.getByRole('region', { name: 'Tu test vocacional' });
    await expect(enInicio).toContainText('SAI');
    await capturar(page, '05-inicio-con-resultado');

    // Repetir reemplaza el resultado.
    await enInicio.getByRole('link', { name: 'Repetir' }).click();
    await page.getByRole('button', { name: 'Empezar el test' }).click();
    for (let pagina = 1; pagina <= 7; pagina++) {
      await responderPagina(page, REALISTA);
      await page
        .getByRole('button', { name: pagina < 7 ? 'Siguiente' : 'Ver mi resultado' })
        .click();
    }
    await expect(page.getByLabel(/^RIC:/)).toBeVisible();
    await page.getByRole('link', { name: 'Volver al inicio' }).click();
    await expect(page.getByRole('region', { name: 'Tu test vocacional' })).toContainText('RIC');
  });
});
