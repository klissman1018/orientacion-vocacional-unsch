import { describe, expect, it } from 'vitest';
import { ErrorApi } from '../http/problema';
import { MENSAJE_GENERICO, MENSAJES_ERROR, mensajeDeError } from './mensajes';

/** Todos los `code` de la tabla de contracts/api-v1.md (más los de cada endpoint). */
const CODIGOS_DEL_CONTRATO = [
  'validacion',
  'credenciales_invalidas',
  'cuenta_bloqueada_temporalmente',
  'cuenta_suspendida',
  'correo_registrado',
  'eliminacion_en_curso',
  'menor_de_14',
  'tutor_requerido',
  'version_desactualizada',
  'rol_no_permitido',
  'transicion_rol_no_permitida',
  'token_expirado',
  'sesion_invalida',
  'sin_permiso',
  'consentimiento_requerido',
  'cambio_password_requerido',
  'password_actual_incorrecta',
  'password_igual_a_actual',
  'ultimo_administrador',
  'no_puede_suspenderse_a_si_mismo',
  'transicion_estado_invalida',
  'eliminacion_no_pendiente',
  'no_encontrado',
  'demasiadas_peticiones',
  'servicio_no_disponible',
];

describe('mensajes de error', () => {
  it.each(CODIGOS_DEL_CONTRATO)('tiene un mensaje para %s', (code) => {
    expect(MENSAJES_ERROR[code]).toBeTruthy();
  });

  it('usa el mensaje exacto del contrato', () => {
    expect(mensajeDeError(new ErrorApi({ code: 'ultimo_administrador', status: 409 }))).toBe(
      'La universidad necesita al menos un administrador activo.',
    );
  });

  it('muestra los minutos del bloqueo desde Retry-After', () => {
    const error = new ErrorApi({
      code: 'cuenta_bloqueada_temporalmente',
      status: 429,
      retryAfter: 840,
    });
    expect(mensajeDeError(error)).toBe(
      'Hiciste varios intentos seguidos. Podrás volver a intentarlo en 14 minutos.',
    );
  });

  it('un 5xx desconocido usa el mensaje de error interno; lo demás, el genérico', () => {
    expect(mensajeDeError(new ErrorApi({ code: 'raro', status: 502 }))).toBe(
      MENSAJES_ERROR.error_interno,
    );
    expect(mensajeDeError(new ErrorApi({ code: 'raro', status: 418 }))).toBe(MENSAJE_GENERICO);
    expect(mensajeDeError(new Error('x'))).toBe(MENSAJE_GENERICO);
  });
});
