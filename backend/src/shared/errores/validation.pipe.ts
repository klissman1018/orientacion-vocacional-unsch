import { ValidationPipe, type ValidationError } from '@nestjs/common';
import { CodigoError } from './codigos';
import { type ErrorDeCampo, ProblemaException } from './problema.exception';

/** Aplana los errores de class-validator a `{ campo: 'a.b', mensaje }`. */
export function aplanarErrores(errores: ValidationError[], prefijo = ''): ErrorDeCampo[] {
  return errores.flatMap((error) => {
    const campo = prefijo ? `${prefijo}.${error.property}` : error.property;
    const propios = Object.entries(error.constraints ?? {}).map(([regla, mensaje]) => ({
      campo,
      mensaje: regla === 'whitelistValidation' ? 'Este campo no está permitido.' : mensaje,
    }));
    return [...propios, ...aplanarErrores(error.children ?? [], campo)];
  });
}

/**
 * Código de negocio declarado en una regla con `context: { codigo }` (por ejemplo, `@IsIn` del
 * rol del registro → `rol_no_permitido`). Sin ninguno, el error es `validacion`.
 */
export function codigoDeErrores(errores: ValidationError[]): CodigoError {
  for (const error of errores) {
    for (const contexto of Object.values(error.contexts ?? {})) {
      const codigo = (contexto as { codigo?: unknown } | undefined)?.codigo;
      if (Object.values(CodigoError).includes(codigo as CodigoError)) return codigo as CodigoError;
    }
    const interior = codigoDeErrores(error.children ?? []);
    if (interior !== CodigoError.Validacion) return interior;
  }
  return CodigoError.Validacion;
}

/** `whitelist` + `forbidNonWhitelisted` + `transform`; los errores responden 422 `validacion`. */
export function crearValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    stopAtFirstError: false,
    validationError: { target: false, value: false },
    exceptionFactory: (errores) =>
      new ProblemaException(codigoDeErrores(errores), {
        detail: 'Revisa los campos marcados.',
        errors: aplanarErrores(errores),
      }),
  });
}
