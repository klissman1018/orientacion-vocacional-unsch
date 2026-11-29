/**
 * Anonimización de una cuenta al vencer el periodo de gracia (FR-031b, FR-032, research R-11).
 * Reglas puras: qué se borra de cada tabla. La aplicación las ejecuta en una transacción.
 */

const DIA_MS = 24 * 60 * 60 * 1000;

export interface PlanAnonimizacion {
  /** `usuarios`: el correo queda libre (varios `NULL` no chocan en el UNIQUE). */
  usuario: {
    email: null;
    passwordHash: null;
    estado: 'anonimizada';
    anonimizadaAt: Date;
    deletedAt: Date;
  };
  perfil: {
    nombres: null;
    apellidos: null;
    anioNacimiento: null;
    colegioProcedencia: null;
    carreraId: null;
    ciclo: null;
    preferencias: Record<string, never>;
  };
  /** Se conservan `tipo`, `version_documento` y `aceptado_at`: la constancia del consentimiento. */
  consentimiento: { ip: null; emailTutor: null };
  /** Se conserva el actor (`usuario_id`, un UUID que no identifica a nadie) y la acción. */
  auditoria: { ip: null };
}

export function planDeAnonimizacion(ahora: Date): PlanAnonimizacion {
  return {
    usuario: {
      email: null,
      passwordHash: null,
      estado: 'anonimizada',
      anonimizadaAt: ahora,
      deletedAt: ahora,
    },
    perfil: {
      nombres: null,
      apellidos: null,
      anioNacimiento: null,
      colegioProcedencia: null,
      carreraId: null,
      ciclo: null,
      preferencias: {},
    },
    consentimiento: { ip: null, emailTutor: null },
    auditoria: { ip: null },
  };
}

/** Desde cuándo se puede anonimizar: la solicitud más `diasGracia` días de 24 h. */
export function fechaAnonimizacion(solicitadaAt: Date, diasGracia: number): Date {
  if (!Number.isInteger(diasGracia) || diasGracia < 1) {
    throw new Error(`El periodo de gracia debe ser de 1 día o más (recibido: ${diasGracia}).`);
  }
  return new Date(solicitadaAt.getTime() + diasGracia * DIA_MS);
}
