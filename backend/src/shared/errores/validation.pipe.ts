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

/** `whitelist` + `forbidNonWhitelisted` + `transform`; los errores responden 422 `validacion`. */
export function crearValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    stopAtFirstError: false,
    validationError: { target: false, value: false },
    exceptionFactory: (errores) =>
      new ProblemaException(CodigoError.Validacion, {
        detail: 'Revisa los campos marcados.',
        errors: aplanarErrores(errores),
      }),
  });
}
