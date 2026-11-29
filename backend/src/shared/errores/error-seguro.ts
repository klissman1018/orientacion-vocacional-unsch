import { Prisma } from '@prisma/client';

type ErrorDePrisma =
  | Prisma.PrismaClientValidationError
  | Prisma.PrismaClientKnownRequestError
  | Prisma.PrismaClientUnknownRequestError
  | Prisma.PrismaClientRustPanicError
  | Prisma.PrismaClientInitializationError;

function esErrorDePrisma(error: unknown): error is ErrorDePrisma {
  return (
    error instanceof Prisma.PrismaClientValidationError ||
    error instanceof Prisma.PrismaClientKnownRequestError ||
    error instanceof Prisma.PrismaClientUnknownRequestError ||
    error instanceof Prisma.PrismaClientRustPanicError ||
    error instanceof Prisma.PrismaClientInitializationError
  );
}

/**
 * Versión del error apta para el log y Sentry (revisión de seguridad, T165). Los mensajes de
 * Prisma incluyen la consulta con sus argumentos (correos, hashes de contraseñas, nombres), y la
 * redacción del logger trabaja por claves, no dentro de un texto. Se conservan el nombre, el
 * código y la pila (solo las líneas `at …`); el mensaje se omite. Los demás errores no cambian.
 */
export function errorSeguro(error: unknown): unknown {
  if (!esErrorDePrisma(error)) return error;
  const codigo = 'code' in error && typeof error.code === 'string' ? ` ${error.code}` : '';
  const seguro = new Error(
    `${error.name}${codigo} (mensaje omitido: puede contener datos personales)`,
  );
  seguro.name = error.name;
  const pila = (error.stack ?? '').split('\n').filter((linea) => /^\s+at /.test(linea));
  seguro.stack = [`${seguro.name}: ${seguro.message}`, ...pila].join('\n');
  return seguro;
}
