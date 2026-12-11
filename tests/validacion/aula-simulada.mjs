/**
 * Aula simulada (F02, T069; spec US4 escenario 6, FR-024): 40 estudiantes se registran en la misma
 * clase desde una sola IP. Ni el borde (50 cada 10 s en /auth/*) ni la API (LIMITE_REGISTRO_IP_MIN,
 * 60 por minuto) deben responder 429.
 *
 *   node tests/validacion/aula-simulada.mjs --confirmar
 *
 * Solo contra staging: crea 40 cuentas `aula-<marca>-NN@prueba.local` (datos sintéticos). Se borran
 * con `limpiar-usuarios-prueba` dentro de `api` de staging (runbook §3). Sin `--confirmar` no envía
 * nada. Un registro cada 1,25 s: 40 en unos 50 s, dentro del mismo minuto.
 */
import { pathToFileURL } from 'node:url';

const API = 'https://api-staging.impulsov.com/api/v1';
export const ESTUDIANTES = 40;
const INTERVALO_MS = 1_250;

/** Envía los registros y devuelve el código de salida. */
export async function ejecutar(
  argumentos,
  {
    fetch = globalThis.fetch,
    log = console.log,
    dormir = (ms) => new Promise((resolver) => setTimeout(resolver, ms)),
    ahora = Date.now,
  } = {},
) {
  if (!argumentos.includes('--confirmar')) {
    log(
      `Crea ${ESTUDIANTES} cuentas de prueba en STAGING (${API}). Repite con --confirmar para enviarlas.`,
    );
    return 1;
  }

  const legales = await fetch(`${API}/documentos-legales/vigentes`);
  if (!legales.ok) {
    log(`✗ documentos legales: ${legales.status} (¿staging dormido? ejecuta Despertar staging)`);
    return 1;
  }
  const { terminos, privacidad } = await legales.json();
  const consentimientos = {
    terminosVersion: terminos.version,
    privacidadVersion: privacidad.version,
  };
  const marca = ahora();
  // Adulto, como el humo: de 14 a 17 años la API exige la declaración del tutor (F01).
  const anioNacimiento = new Date().getFullYear() - 18;

  const inicio = ahora();
  const pendientes = [];
  for (let i = 1; i <= ESTUDIANTES; i += 1) {
    if (i > 1) await dormir(INTERVALO_MS);
    const cuerpo = {
      rol: 'postulante',
      email: `aula-${marca}-${String(i).padStart(2, '0')}@prueba.local`,
      password: `Aula-${marca}-${i}x`,
      anioNacimiento,
      consentimientos,
    };
    pendientes.push(
      fetch(`${API}/auth/registro`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cuerpo),
      }).then(
        async (r) => ({ status: r.status, codigo: (await r.json().catch(() => ({}))).code }),
        (error) => ({ status: 0, codigo: error?.cause?.code ?? String(error) }),
      ),
    );
  }
  const respuestas = await Promise.all(pendientes);
  const segundos = ((ahora() - inicio) / 1000).toFixed(1);

  const por = new Map();
  for (const r of respuestas) {
    const clave = r.status === 201 ? '201' : `${r.status} ${r.codigo ?? ''}`.trim();
    por.set(clave, (por.get(clave) ?? 0) + 1);
  }
  const resumen = [...por].map(([k, n]) => `${k}: ${n}`).join(', ');
  const limitadas = respuestas.filter((r) => r.status === 429).length;
  const creadas = por.get('201') ?? 0;
  log(`${ESTUDIANTES} registros en ${segundos} s · ${resumen}`);
  if (limitadas === 0 && creadas === ESTUDIANTES) {
    log(`✓ ninguna 429: el aula entera se registró (cuentas aula-${marca}-*@prueba.local)`);
    return 0;
  }
  log(`✗ ${limitadas} respuestas 429 y ${creadas} de ${ESTUDIANTES} cuentas creadas`);
  return 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = await ejecutar(process.argv.slice(2));
}
