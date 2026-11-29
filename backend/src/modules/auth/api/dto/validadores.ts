import { Transform } from 'class-transformer';
import { registerDecorator, type ValidationOptions } from 'class-validator';
import { esCorreoValido, normalizarCorreo } from '../../domain/correo';
import { esContrasenaValida } from '../../domain/politica-contrasena';

/** Mensajes de contracts/reglas-validacion.md (es-PE, de tú). */
export const MENSAJES = {
  email: 'Escribe un correo válido, por ejemplo nombre@correo.com.',
  password: 'Tu contraseña debe tener al menos 8 caracteres, una letra y un número.',
  rol: 'Elige si eres postulante o estudiante.',
  anio: 'Revisa el año de nacimiento.',
  emailTutor: 'Escribe un correo válido para tu tutor o déjalo vacío.',
  consentimientos: 'Para continuar, acepta los términos y la política de privacidad.',
} as const;

/** `trim` + minúsculas antes de validar (FR-002). Deja intacto lo que no es texto. */
export const NormalizarCorreo = (): PropertyDecorator =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? normalizarCorreo(value) : value,
  );

/** Un texto vacío cuenta como "no lo dio" (campos opcionales como `emailTutor`). */
export const VacioComoAusente = (): PropertyDecorator =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' && value.trim() === '' ? undefined : value,
  );

/** Correo con el mismo algoritmo que el dominio y el frontend (research R-15). */
export function EsCorreo(opciones?: ValidationOptions): PropertyDecorator {
  return (objetivo, propiedad) =>
    registerDecorator({
      name: 'esCorreo',
      target: objetivo.constructor,
      propertyName: propiedad as string,
      options: { message: MENSAJES.email, ...opciones },
      validator: {
        validate: (valor: unknown) => typeof valor === 'string' && esCorreoValido(valor),
      },
    });
}

/** ≥ 8 caracteres, ≤ 72 bytes, una letra y un número (FR-003). */
export function EsContrasenaSegura(opciones?: ValidationOptions): PropertyDecorator {
  return (objetivo, propiedad) =>
    registerDecorator({
      name: 'esContrasenaSegura',
      target: objetivo.constructor,
      propertyName: propiedad as string,
      options: { message: MENSAJES.password, ...opciones },
      validator: {
        validate: (valor: unknown) => typeof valor === 'string' && esContrasenaValida(valor),
      },
    });
}
