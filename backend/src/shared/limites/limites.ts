import { type ExecutionContext, SetMetadata } from '@nestjs/common';
import type { ThrottlerOptions } from '@nestjs/throttler';
import type { Configuracion } from '../config/configuracion';

/**
 * Límites fijos por IP (research R-06). `default` aplica a toda la API. El de registro sale de
 * `LIMITE_REGISTRO_IP_MIN` (F02, R-12; antes 10 fijo).
 */
export const LIMITES = {
  default: { ttl: 60_000, limit: 100 },
  login: { ttl: 60_000, limit: 20 },
} as const;

export type LimiteDeRuta = 'registro' | 'login';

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
export function crearLimitadores(
  config: Pick<Configuracion, 'LIMITE_REGISTRO_IP_MIN'>,
): ThrottlerOptions[] {
  const conNombre: Record<LimiteDeRuta, { ttl: number; limit: number }> = {
    registro: { ttl: 60_000, limit: config.LIMITE_REGISTRO_IP_MIN },
    login: LIMITES.login,
  };
  return [
    { name: 'default', ...LIMITES.default },
    ...(['registro', 'login'] as const).map((nombre) => ({
      name: nombre,
      ...conNombre[nombre],
      skipIf: (contexto: ExecutionContext) => limiteDe(contexto) !== nombre,
    })),
  ];
}
