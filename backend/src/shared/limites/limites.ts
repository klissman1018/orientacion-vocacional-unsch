import { type ExecutionContext, SetMetadata } from '@nestjs/common';
import type { ThrottlerOptions } from '@nestjs/throttler';

/** Límites por IP (research R-06). `default` aplica a toda la API. */
export const LIMITES = {
  default: { ttl: 60_000, limit: 100 },
  registro: { ttl: 60_000, limit: 10 },
  login: { ttl: 60_000, limit: 20 },
} as const;

export type LimiteDeRuta = Exclude<keyof typeof LIMITES, 'default'>;

export const CLAVE_LIMITE_RUTA = 'limites:ruta';

/** Aplica, además del general, el límite con nombre a esta ruta (por ejemplo, `login`). */
export const LimiteDeRuta = (nombre: LimiteDeRuta): MethodDecorator =>
  SetMetadata(CLAVE_LIMITE_RUTA, nombre);

function limiteDe(contexto: ExecutionContext): LimiteDeRuta | undefined {
  return Reflect.getMetadata(CLAVE_LIMITE_RUTA, contexto.getHandler()) as LimiteDeRuta | undefined;
}

/**
 * Los limitadores con nombre solo cuentan en las rutas que los piden con `@LimiteDeRuta`; sin
 * `skipIf`, @nestjs/throttler aplicaría todos a todas las rutas.
 */
export function crearLimitadores(): ThrottlerOptions[] {
  return [
    { name: 'default', ...LIMITES.default },
    ...(['registro', 'login'] as const).map((nombre) => ({
      name: nombre,
      ...LIMITES[nombre],
      skipIf: (contexto: ExecutionContext) => limiteDe(contexto) !== nombre,
    })),
  ];
}
