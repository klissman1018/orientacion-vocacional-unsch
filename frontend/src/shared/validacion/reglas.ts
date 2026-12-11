/**
 * Reglas de validación compartidas (contracts/reglas-validacion.md). Son las mismas que los DTOs
 * del backend: ambas suites recorren `tests/fixtures/reglas-validacion.json` (research R-15).
 */
import { z } from './zod';

// --- Mensajes (es-PE, de tú) ---
export const MENSAJES = {
  email: 'Escribe un correo válido, por ejemplo nombre@correo.com.',
  password: 'Tu contraseña aún no cumple todas las reglas.',
  rol: 'Elige si eres postulante o estudiante.',
  menorDe14: 'Para usar Ruta Wari necesitas tener al menos 14 años. ¡Te esperamos pronto!',
  anioInvalido: 'Revisa el año de nacimiento.',
  tutor:
    'Como tienes menos de 18 años, necesitamos que confirmes que tu mamá, papá o tutor está de acuerdo.',
  emailTutor: 'Escribe un correo válido para tu tutor o déjalo vacío.',
  consentimientos: 'Para continuar, acepta los términos y la política de privacidad.',
  nombres: 'Escribe tu nombre solo con letras.',
  colegio: 'Escribe el nombre de tu colegio.',
  carrera: 'Elige una carrera de la lista.',
  ciclo: 'El ciclo va del 1 al 12.',
  q: 'Escribe al menos 2 letras para buscar.',
} as const;

// --- Correo (mismo algoritmo que backend/src/modules/auth/domain/correo.ts) ---
export const MAXIMO_CARACTERES_CORREO = 254;
const PARTE_LOCAL = /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/;
const ETIQUETA_DOMINIO = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const DOMINIO_SUPERIOR = /^[a-z]{2,63}$/;

export function normalizarCorreo(correo: string): string {
  return correo.trim().toLowerCase();
}

/** Valida un correo ya normalizado. */
export function esCorreoValido(correo: string): boolean {
  if (correo.length === 0 || correo.length > MAXIMO_CARACTERES_CORREO) return false;
  const arroba = correo.lastIndexOf('@');
  if (arroba <= 0 || arroba !== correo.indexOf('@')) return false;
  const local = correo.slice(0, arroba);
  const etiquetas = correo.slice(arroba + 1).split('.');
  if (local.length > 64 || !PARTE_LOCAL.test(local) || etiquetas.length < 2) return false;
  return (
    etiquetas.every((e) => ETIQUETA_DOMINIO.test(e)) &&
    DOMINIO_SUPERIOR.test(etiquetas[etiquetas.length - 1])
  );
}

export const esquemaEmail = z
  .string({ error: MENSAJES.email })
  .transform(normalizarCorreo)
  .refine(esCorreoValido, { error: MENSAJES.email });

// --- Contraseña (mismo algoritmo que backend/src/modules/auth/domain/politica-contrasena.ts) ---
export type ReglaContrasena = 'minimo' | 'maximoBytes' | 'letra' | 'numero';

/** Textos de la lista que se marca en vivo en `CampoContrasena`. */
export const REGLAS_CONTRASENA: readonly { regla: ReglaContrasena; texto: string }[] = [
  { regla: 'minimo', texto: 'Al menos 8 caracteres' },
  { regla: 'letra', texto: 'Al menos una letra' },
  { regla: 'numero', texto: 'Al menos un número' },
];

/** Devuelve las reglas incumplidas. `maximoBytes` (72 bytes, límite de bcrypt) casi nunca aplica. */
export function validarContrasena(contrasena: string): ReglaContrasena[] {
  const incumplidas: ReglaContrasena[] = [];
  if ([...contrasena].length < 8) incumplidas.push('minimo');
  if (new TextEncoder().encode(contrasena).length > 72) incumplidas.push('maximoBytes');
  if (!/\p{L}/u.test(contrasena)) incumplidas.push('letra');
  if (!/\p{N}/u.test(contrasena)) incumplidas.push('numero');
  return incumplidas;
}

export const esquemaPassword = z.string({ error: MENSAJES.password }).superRefine((valor, ctx) => {
  const incumplidas = validarContrasena(valor);
  if (incumplidas.includes('maximoBytes')) {
    ctx.addIssue({ code: 'custom', message: 'Tu contraseña es demasiado larga.' });
  } else if (incumplidas.length > 0) {
    ctx.addIssue({ code: 'custom', message: MENSAJES.password });
  }
});

// --- Rol del registro ---
export const esquemaRol = z.enum(['postulante', 'estudiante'], { error: MENSAJES.rol });

// --- Edad (mismo criterio que politica-edad del backend: 14 a 100 años) ---
export const EDAD_MINIMA = 14;
export const EDAD_ADULTA = 18;
export const EDAD_MAXIMA = 100;

/** Año actual en Lima (America/Lima), como el backend. */
export function anioActualLima(ahora = new Date()): number {
  return Number(
    new Intl.DateTimeFormat('es-PE', { year: 'numeric', timeZone: 'America/Lima' }).format(ahora),
  );
}

export function edadSegunAnio(anioNacimiento: number, anioActual: number): number {
  return anioActual - anioNacimiento;
}

/** De 14 a 17 años hace falta la declaración del tutor. */
export function requiereTutor(anioNacimiento: number, anioActual: number): boolean {
  const edad = edadSegunAnio(anioNacimiento, anioActual);
  return edad >= EDAD_MINIMA && edad < EDAD_ADULTA;
}

export function esMenorDe14(anioNacimiento: number, anioActual: number): boolean {
  return edadSegunAnio(anioNacimiento, anioActual) < EDAD_MINIMA;
}

export function crearEsquemaAnioNacimiento(anioActual = anioActualLima()) {
  return z
    .number({ error: MENSAJES.anioInvalido })
    .int({ error: MENSAJES.anioInvalido })
    .superRefine((anio, ctx) => {
      const edad = edadSegunAnio(anio, anioActual);
      if (edad < EDAD_MINIMA) ctx.addIssue({ code: 'custom', message: MENSAJES.menorDe14 });
      else if (edad > EDAD_MAXIMA) ctx.addIssue({ code: 'custom', message: MENSAJES.anioInvalido });
    });
}

/** `declaracionTutor` debe ser `true` si la edad está entre 14 y 17; si no, se ignora. */
export function crearEsquemaTutor(anioActual = anioActualLima()) {
  return z
    .object({
      anioNacimiento: z.number(),
      declaracionTutor: z.boolean().nullish(),
    })
    .superRefine(({ anioNacimiento, declaracionTutor }, ctx) => {
      if (requiereTutor(anioNacimiento, anioActual) && declaracionTutor !== true) {
        ctx.addIssue({ code: 'custom', path: ['declaracionTutor'], message: MENSAJES.tutor });
      }
    });
}

/** Correo del tutor: opcional (vacío = no lo dio), válido y distinto del correo del usuario. */
export function crearEsquemaEmailTutor(emailUsuario: string) {
  const propio = normalizarCorreo(emailUsuario);
  return z
    .string()
    .nullish()
    .transform((valor) =>
      valor === null || valor === undefined || valor.trim() === ''
        ? undefined
        : normalizarCorreo(valor),
    )
    .refine((valor) => valor === undefined || (esCorreoValido(valor) && valor !== propio), {
      error: MENSAJES.emailTutor,
    });
}

// --- Consentimientos ---
export const esquemaVersionConsentimiento = z
  .number({ error: MENSAJES.consentimientos })
  .int({ error: MENSAJES.consentimientos })
  .min(1, { error: MENSAJES.consentimientos });

// --- Perfil ---
const SOLO_LETRAS = /^[\p{L}' -]+$/u;

export const esquemaNombres = z
  .string({ error: MENSAJES.nombres })
  .trim()
  .min(1, { error: MENSAJES.nombres })
  .max(80, { error: 'Puedes usar hasta 80 caracteres.' })
  .refine((v) => SOLO_LETRAS.test(v) && /\p{L}/u.test(v), { error: MENSAJES.nombres });

export const esquemaColegio = z
  .string({ error: MENSAJES.colegio })
  .trim()
  .min(2, { error: MENSAJES.colegio })
  .max(120, { error: 'Puedes usar hasta 120 caracteres.' });

/** Formato UUID; que la carrera exista y esté activa lo comprueba la API. */
export const esquemaCarreraId = z
  .string({ error: MENSAJES.carrera })
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, {
    error: MENSAJES.carrera,
  });

export const esquemaCiclo = z
  .number({ error: MENSAJES.ciclo })
  .int({ error: MENSAJES.ciclo })
  .min(1, { error: MENSAJES.ciclo })
  .max(12, { error: MENSAJES.ciclo });

export const esquemaModalidad = z.enum(['presencial', 'semipresencial', 'sin_preferencia']);
export const esquemaSede = z.enum(['huamanga', 'otra', 'sin_preferencia']);
export const esquemaNotificaciones = z.boolean();

export const esquemaPreferencias = z.object({
  modalidad: esquemaModalidad,
  sede: esquemaSede,
  notificaciones: esquemaNotificaciones,
});

// --- Búsqueda del administrador ---
export const esquemaBusqueda = z
  .string({ error: MENSAJES.q })
  .trim()
  .min(2, { error: MENSAJES.q })
  .max(100, { error: 'Puedes buscar con hasta 100 caracteres.' });
