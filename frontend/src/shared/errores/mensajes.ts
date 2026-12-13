import { ErrorApi } from '../http/problema';

/**
 * Mensaje amable en español para cada `code` de contracts/api-v1.md. Explica qué pasó y qué
 * hacer, sin culpar a nadie (DESIGN.md §7).
 */
export const MENSAJES_ERROR: Record<string, string> = {
  validacion: 'Revisa los campos marcados.',
  solicitud_invalida:
    'No pudimos entender lo que se envió. Recarga la página e inténtalo otra vez.',
  credenciales_invalidas: 'El correo o la contraseña no coinciden. Revísalos e inténtalo otra vez.',
  cuenta_bloqueada_temporalmente:
    'Hiciste varios intentos seguidos. Podrás volver a intentarlo en {min} minutos.',
  cuenta_suspendida:
    'Tu cuenta está suspendida. Escríbele al equipo de orientación de tu universidad.',
  correo_registrado: 'Ya existe una cuenta con este correo. ¿Quieres ingresar?',
  eliminacion_en_curso: 'Este correo tiene una eliminación en curso. Ingresa para cancelarla.',
  menor_de_14: 'Para usar Ruta Wari necesitas tener al menos 14 años. ¡Te esperamos pronto!',
  tutor_requerido:
    'Como tienes menos de 18 años, necesitamos que confirmes que tu mamá, papá o tutor está de acuerdo.',
  version_desactualizada: 'Actualizamos los términos. Léelos de nuevo antes de continuar.',
  rol_no_permitido: 'No puedes elegir ese tipo de cuenta.',
  transicion_rol_no_permitida: 'No puedes elegir ese tipo de cuenta.',
  token_expirado: 'Tu sesión terminó. Ingresa de nuevo.',
  sesion_invalida: 'Tu sesión terminó. Ingresa de nuevo.',
  sin_permiso: 'No tienes permiso para ver esta página.',
  consentimiento_requerido: 'Antes de seguir, revisa y acepta los documentos actualizados.',
  cambio_password_requerido: 'Antes de seguir, elige una contraseña nueva.',
  password_actual_incorrecta: 'La contraseña actual no es correcta.',
  password_igual_a_actual: 'La contraseña nueva debe ser distinta de la actual.',
  version_cuestionario_desactualizada:
    'Actualizamos las preguntas del test. Vuelve a empezarlo, por favor.',
  sin_resultado: 'Todavía no hiciste el test vocacional.',
  ultimo_administrador: 'La universidad necesita al menos un administrador activo.',
  no_puede_suspenderse_a_si_mismo: 'No puedes suspender tu propia cuenta.',
  transicion_estado_invalida: 'Esa cuenta ya está en ese estado. Recarga la lista.',
  eliminacion_no_pendiente: 'Tu cuenta ya no tiene una eliminación pendiente.',
  no_encontrado: 'No encontramos lo que buscas.',
  conflicto: 'Alguien cambió estos datos hace un momento. Recarga e inténtalo otra vez.',
  demasiadas_peticiones: 'Vas muy rápido. Espera un momento.',
  servicio_no_disponible: 'Tenemos un problema momentáneo. Inténtalo en unos minutos.',
  error_interno: 'Algo falló de nuestro lado. Inténtalo otra vez en un momento.',
  red: 'No pudimos conectarnos. Revisa tu internet e inténtalo otra vez.',
};

export const MENSAJE_GENERICO = 'Algo salió mal. Inténtalo otra vez en un momento.';

/** Minutos para mostrar en un bloqueo, redondeados hacia arriba (mínimo 1). */
export function minutosDe(segundos: number | undefined): number {
  return Math.max(1, Math.ceil((segundos ?? 60) / 60));
}

/** Traduce cualquier error (de la API, de red o desconocido) a un mensaje para la persona. */
export function mensajeDeError(error: unknown): string {
  if (!(error instanceof ErrorApi)) return MENSAJE_GENERICO;
  const plantilla =
    MENSAJES_ERROR[error.code] ??
    (error.status >= 500 ? MENSAJES_ERROR.error_interno : MENSAJE_GENERICO);
  return plantilla.replace('{min}', String(minutosDe(error.retryAfter)));
}
