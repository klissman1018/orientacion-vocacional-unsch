/** Códigos de error estables de contracts/api-v1.md. El frontend traduce cada uno a un mensaje. */
export enum CodigoError {
  Validacion = 'validacion',
  SolicitudInvalida = 'solicitud_invalida',
  CredencialesInvalidas = 'credenciales_invalidas',
  CuentaBloqueadaTemporalmente = 'cuenta_bloqueada_temporalmente',
  CuentaSuspendida = 'cuenta_suspendida',
  CorreoRegistrado = 'correo_registrado',
  EliminacionEnCurso = 'eliminacion_en_curso',
  MenorDe14 = 'menor_de_14',
  TutorRequerido = 'tutor_requerido',
  VersionDesactualizada = 'version_desactualizada',
  RolNoPermitido = 'rol_no_permitido',
  TransicionRolNoPermitida = 'transicion_rol_no_permitida',
  TokenExpirado = 'token_expirado',
  SesionInvalida = 'sesion_invalida',
  SinPermiso = 'sin_permiso',
  OrigenNoPermitido = 'origen_no_permitido',
  ConsentimientoRequerido = 'consentimiento_requerido',
  CambioPasswordRequerido = 'cambio_password_requerido',
  PasswordActualIncorrecta = 'password_actual_incorrecta',
  PasswordIgualAActual = 'password_igual_a_actual',
  UltimoAdministrador = 'ultimo_administrador',
  NoPuedeSuspenderseASiMismo = 'no_puede_suspenderse_a_si_mismo',
  TransicionEstadoInvalida = 'transicion_estado_invalida',
  EliminacionNoPendiente = 'eliminacion_no_pendiente',
  VersionCuestionarioDesactualizada = 'version_cuestionario_desactualizada',
  SinResultado = 'sin_resultado',
  NoEncontrado = 'no_encontrado',
  Conflicto = 'conflicto',
  DemasiadasPeticiones = 'demasiadas_peticiones',
  ServicioNoDisponible = 'servicio_no_disponible',
  ErrorInterno = 'error_interno',
}

interface DefinicionError {
  status: number;
  titulo: string;
}

/** Estado HTTP y título (`title` de RFC 9457) de cada código. */
export const DEFINICION_ERRORES: Record<CodigoError, DefinicionError> = {
  [CodigoError.Validacion]: { status: 422, titulo: 'Los datos enviados no son válidos' },
  [CodigoError.SolicitudInvalida]: { status: 400, titulo: 'La solicitud no se pudo interpretar' },
  [CodigoError.CredencialesInvalidas]: { status: 401, titulo: 'Credenciales inválidas' },
  [CodigoError.CuentaBloqueadaTemporalmente]: {
    status: 429,
    titulo: 'Demasiados intentos fallidos',
  },
  [CodigoError.CuentaSuspendida]: { status: 403, titulo: 'Cuenta suspendida' },
  [CodigoError.CorreoRegistrado]: { status: 409, titulo: 'El correo ya está registrado' },
  [CodigoError.EliminacionEnCurso]: { status: 409, titulo: 'Eliminación de cuenta en curso' },
  [CodigoError.MenorDe14]: { status: 422, titulo: 'Edad mínima no alcanzada' },
  [CodigoError.TutorRequerido]: { status: 422, titulo: 'Falta la autorización del tutor' },
  [CodigoError.VersionDesactualizada]: {
    status: 409,
    titulo: 'La versión de los documentos cambió',
  },
  [CodigoError.RolNoPermitido]: { status: 422, titulo: 'Rol no permitido' },
  [CodigoError.TransicionRolNoPermitida]: { status: 422, titulo: 'Cambio de rol no permitido' },
  [CodigoError.TokenExpirado]: { status: 401, titulo: 'El token de acceso venció' },
  [CodigoError.SesionInvalida]: { status: 401, titulo: 'Sesión inválida' },
  [CodigoError.SinPermiso]: { status: 403, titulo: 'Sin permiso' },
  [CodigoError.OrigenNoPermitido]: {
    status: 403,
    titulo: 'La petición no llegó a través del borde',
  },
  [CodigoError.ConsentimientoRequerido]: {
    status: 403,
    titulo: 'Hay documentos legales pendientes de aceptar',
  },
  [CodigoError.CambioPasswordRequerido]: {
    status: 403,
    titulo: 'Debes cambiar tu contraseña',
  },
  [CodigoError.PasswordActualIncorrecta]: {
    status: 422,
    titulo: 'La contraseña actual no es correcta',
  },
  [CodigoError.PasswordIgualAActual]: {
    status: 422,
    titulo: 'La nueva contraseña es igual a la actual',
  },
  [CodigoError.UltimoAdministrador]: { status: 409, titulo: 'Último administrador activo' },
  [CodigoError.NoPuedeSuspenderseASiMismo]: {
    status: 409,
    titulo: 'No puedes suspender tu propia cuenta',
  },
  [CodigoError.TransicionEstadoInvalida]: {
    status: 409,
    titulo: 'Cambio de estado no permitido',
  },
  [CodigoError.EliminacionNoPendiente]: {
    status: 409,
    titulo: 'La cuenta no tiene una eliminación pendiente',
  },
  [CodigoError.VersionCuestionarioDesactualizada]: {
    status: 422,
    titulo: 'El cuestionario cambió; vuelve a cargarlo',
  },
  [CodigoError.SinResultado]: { status: 404, titulo: 'Todavía no hay un resultado del test' },
  [CodigoError.NoEncontrado]: { status: 404, titulo: 'No encontrado' },
  [CodigoError.Conflicto]: { status: 409, titulo: 'Conflicto con el estado actual' },
  [CodigoError.DemasiadasPeticiones]: { status: 429, titulo: 'Demasiadas peticiones' },
  [CodigoError.ServicioNoDisponible]: { status: 503, titulo: 'Servicio no disponible' },
  [CodigoError.ErrorInterno]: { status: 500, titulo: 'Error interno' },
};
