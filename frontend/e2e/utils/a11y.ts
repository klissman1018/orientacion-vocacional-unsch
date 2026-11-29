import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

/** Área táctil mínima (DESIGN.md §10, contracts/ui-rutas.md). */
const AREA_TACTIL_PX = 44;

/**
 * Controles que deben medir al menos 44 × 44 px. Se excluyen los enlaces dentro de un párrafo o
 * de una lista de texto (excepción "en línea" de WCAG 2.5.5) y los controles ocultos a propósito
 * (las casillas nativas van debajo de su etiqueta, que es el área táctil real).
 */
const SELECTOR_TACTIL = [
  'button',
  'a[href]',
  'select',
  'input:not([type="checkbox"]):not([type="radio"]):not([type="hidden"])',
  'label:has(input[type="checkbox"])',
  'label:has(input[type="radio"])',
].join(',');

async function controlesPequenos(page: Page): Promise<string[]> {
  return page.locator(SELECTOR_TACTIL).evaluateAll((elementos, minimo) => {
    const pequenos: string[] = [];
    for (const el of elementos) {
      const html = el as HTMLElement;
      const estilo = getComputedStyle(html);
      if (estilo.visibility === 'hidden' || estilo.display === 'none') continue;
      if (html.closest('[inert], [aria-hidden="true"], dialog:not([open])')) continue;
      if (html.closest('.solo-lector')) continue;
      const caja = html.getBoundingClientRect();
      if (caja.width === 0 || caja.height === 0) continue;
      // Enlace en línea dentro de un texto: exento.
      if (html.tagName === 'A' && estilo.display === 'inline') continue;
      if (caja.width < minimo - 0.5 || caja.height < minimo - 0.5) {
        const nombre =
          html.getAttribute('aria-label') ?? html.textContent?.trim().slice(0, 40) ?? '';
        pequenos.push(
          `${html.tagName.toLowerCase()} "${nombre}" (${Math.round(caja.width)}×${Math.round(caja.height)})`,
        );
      }
    }
    return pequenos;
  }, AREA_TACTIL_PX);
}

/**
 * Revisión de accesibilidad de la pantalla actual (FR-037, SC-010), usada por todas las E2E:
 * - axe (WCAG 2.1 A y AA) sin violaciones `serious` ni `critical`, contraste incluido;
 * - exactamente un `<h1>`;
 * - controles táctiles de al menos 44 × 44 px.
 */
export async function checkA11y(page: Page, pantalla: string): Promise<void> {
  // Se mide la pantalla ya quieta: durante un fundido de entrada la opacidad < 1 baja el
  // contraste de forma transitoria. Las animaciones infinitas (indicadores de carga) no se esperan.
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => undefined)),
    ),
  );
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

  expect(await page.locator('h1').count(), `Un solo <h1> en ${pantalla}`).toBe(1);
  expect(await controlesPequenos(page), `Áreas táctiles de 44 px en ${pantalla}`).toEqual([]);
}
