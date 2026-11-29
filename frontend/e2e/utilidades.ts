import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, request } from '@playwright/test';

/** Año en Lima, como el backend: así las pruebas no caducan cuando cambie el año. */
export const ANIO = Number(
  new Intl.DateTimeFormat('es-PE', { year: 'numeric', timeZone: 'America/Lima' }).format(
    new Date(),
  ),
);

export const PASSWORD_E2E = 'clave1234';

/** axe sin violaciones `serious` ni `critical` (WCAG 2.1 AA). */
export async function sinViolacionesGraves(page: Page, pantalla: string) {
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
 * debe cambiar su contraseña) y devuelve su correo.
 */
export async function sembrarPostulante(baseURL: string, prefijo = 'e2e'): Promise<string> {
  const email = `${prefijo}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@prueba.local`;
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
        password: PASSWORD_E2E,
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

/** Llena el formulario de `/ingresar` y envía. */
export async function ingresarDesdeLaPantalla(page: Page, email: string, password = PASSWORD_E2E) {
  await page.getByLabel('Correo').fill(email);
  await page.getByLabel('Contraseña', { exact: true }).fill(password);
  await page.getByRole('button', { name: /^ingresar$/i }).click();
}

/**
 * Crea un administrador de prueba en la base local con `backend/scripts/crear-admin-e2e.ts`
 * (nunca se usa el administrador inicial de la persona). Devuelve su correo.
 */
export function crearAdministradorDePrueba(password: string, debeCambiar = true): string {
  const email = `e2e-admin-${Date.now()}-${Math.floor(Math.random() * 1e6)}@prueba.local`;
  const argumentos = ['tsx', 'scripts/crear-admin-e2e.ts', email, password];
  if (!debeCambiar) argumentos.push('--sin-cambio');
  const resultado = spawnSync('npx', argumentos, {
    cwd: fileURLToPath(new URL('../../backend/', import.meta.url)),
    encoding: 'utf8',
    shell: process.platform === 'win32',
  });
  if (resultado.status !== 0) throw new Error(`No se creó el administrador: ${resultado.stderr}`);
  return email;
}
