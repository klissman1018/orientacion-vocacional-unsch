import { HttpException } from '@nestjs/common';
import { CodigoError, DEFINICION_ERRORES } from './codigos';

export interface ErrorDeCampo {
  campo: string;
  mensaje: string;
}

export interface OpcionesProblema {
  detail?: string;
  errors?: ErrorDeCampo[];
  /** Segundos para la cabecera `Retry-After` (429 y 503). */
  retryAfter?: number;
  /** Datos adicionales seguros para el cliente (nunca datos personales). */
  extra?: Record<string, unknown>;
}

/** Error de negocio con un `code` estable; el filtro global lo convierte en Problem Details. */
export class ProblemaException extends HttpException {
  constructor(
    readonly codigo: CodigoError,
    readonly opciones: OpcionesProblema = {},
  ) {
    const { status, titulo } = DEFINICION_ERRORES[codigo];
    super(opciones.detail ?? titulo, status);
  }
}
