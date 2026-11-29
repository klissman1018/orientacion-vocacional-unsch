import { spawnSync } from 'node:child_process';
import { expect, type Page, request } from '@playwright/test';
import { DIRECTORIO_BACKEND, entornoBackendE2E } from './entorno';

/** Año en Lima, como el backend: así las pruebas no caducan cuando cambie el año. */
export const ANIO = Number(
  new Intl.DateTimeFormat('es-PE', { year: 'numeric', timeZone: 'America/Lima' }).format(
    new Date(),
  ),
);

export const PASSWORD_E2E = 'clave1234';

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
 * Crea un administrador de prueba en la base E2E con `backend/scripts/crear-admin-e2e.ts`
 * (nunca en la base de desarrollo ni con el administrador inicial). Devuelve su correo.
 */
export function crearAdministradorDePrueba(
  password: string,
  debeCambiar = true,
  rol: 'administrador' | 'orientador' = 'administrador',
): string {
  const email = `e2e-${rol}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@prueba.local`;
  const argumentos = ['tsx', 'scripts/crear-admin-e2e.ts', email, password];
  if (!debeCambiar) argumentos.push('--sin-cambio');
  if (rol === 'orientador') argumentos.push('--orientador');
  const resultado = spawnSync('npx', argumentos, {
    cwd: DIRECTORIO_BACKEND,
    env: entornoBackendE2E(),
    encoding: 'utf8',
    shell: process.platform === 'win32',
  });
  if (resultado.status !== 0) throw new Error(`No se creó la cuenta: ${resultado.stderr}`);
  return email;
}
