import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { OpenAPIObject, OperationObject, ResponseObject } from '@nestjs/swagger';
import { CodigoError } from './codigos';

export class ErrorDeCampoDto {
  @ApiProperty({ example: 'email' }) campo!: string;
  @ApiProperty({ example: 'Escribe un correo válido, por ejemplo nombre@correo.com.' })
  mensaje!: string;
}

/** Cuerpo `application/problem+json` (RFC 9457) de todos los errores (contracts/api-v1.md). */
export class ProblemaDto {
  @ApiProperty({ example: '/problemas/credenciales_invalidas' }) type!: string;
  @ApiProperty({ example: 'Credenciales inválidas' }) title!: string;
  @ApiProperty({ example: 401 }) status!: number;
  @ApiProperty({ example: 'Credenciales inválidas' }) detail!: string;
  @ApiProperty({ example: '/api/v1/auth/login' }) instance!: string;
  @ApiProperty({ enum: CodigoError, example: CodigoError.CredencialesInvalidas }) code!: string;
  @ApiPropertyOptional({ example: '0192f6a0-0000-7000-8000-000000000001' }) requestId?: string;
  @ApiPropertyOptional({ type: [ErrorDeCampoDto], description: 'Solo en 422 `validacion`' })
  errors?: ErrorDeCampoDto[];
}

const REF_PROBLEMA = { $ref: '#/components/schemas/ProblemaDto' };
const CONTENIDO_PROBLEMA = { 'application/problem+json': { schema: REF_PROBLEMA } };
const METODOS = ['get', 'put', 'post', 'delete', 'patch'] as const;

/** Errores que puede devolver cualquier ruta (guards globales y filtro de excepciones). */
const COMUNES: Record<string, string> = {
  '429': '`demasiadas_peticiones` (rate limiting por IP) con `Retry-After`',
  '500': '`error_interno`',
};

/** Errores de las rutas autenticadas (JwtAuthGuard, EstadoCuentaGuard y RolesGuard). */
const AUTENTICADAS: Record<string, string> = {
  '401': '`token_expirado` · `sesion_invalida` (sin token, token inválido o revocado)',
  '403': '`sin_permiso` (rol o scope) · `consentimiento_requerido` · `cambio_password_requerido`',
  '503': '`servicio_no_disponible` (no se pudo consultar la revocación en Redis) con `Retry-After`',
};

function agregar(operacion: OperationObject, status: string, descripcion: string): void {
  const actual = operacion.responses[status] as ResponseObject | undefined;
  if (!actual) {
    operacion.responses[status] = { description: descripcion };
  } else if (!actual.description?.includes(descripcion)) {
    actual.description = actual.description
      ? `${actual.description} · ${descripcion}`
      : descripcion;
  }
}

/**
 * Completa el documento OpenAPI (T161): toda respuesta de error usa el esquema `ProblemaDto` con
 * `application/problem+json`, y cada operación declara los errores comunes de los guards
 * globales (los autenticados, solo en las rutas con `bearer`). `/health` se deja tal cual.
 */
export function completarErrores(documento: OpenAPIObject): OpenAPIObject {
  for (const [ruta, item] of Object.entries(documento.paths)) {
    if (!ruta.startsWith('/api/')) continue;
    for (const metodo of METODOS) {
      const operacion = item[metodo];
      if (!operacion) continue;

      for (const [status, descripcion] of Object.entries(COMUNES)) {
        agregar(operacion, status, descripcion);
      }
      if (operacion.requestBody) {
        agregar(operacion, '400', '`solicitud_invalida` (JSON mal formado)');
      }
      const autenticada = (operacion.security ?? []).some((s) => 'bearer' in s);
      if (autenticada) {
        for (const [status, descripcion] of Object.entries(AUTENTICADAS)) {
          agregar(operacion, status, descripcion);
        }
      }

      for (const [status, respuesta] of Object.entries(operacion.responses)) {
        if (Number(status) < 400) continue;
        const r = respuesta as ResponseObject;
        r.content ??= CONTENIDO_PROBLEMA;
      }
    }
  }
  return documento;
}
