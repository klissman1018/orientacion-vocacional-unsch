/**
 * Último administrador (FR-029, US6-AS8): la universidad nunca se queda sin un administrador
 * activo. Quien llama debe contar los administradores activos **con la fila bloqueada**
 * (`SELECT … FOR UPDATE`), para que dos suspensiones simultáneas no dejen cero.
 */
export type MotivoRechazoAdmin = 'no_puede_suspenderse_a_si_mismo' | 'ultimo_administrador';

export interface CuentaObjetivo {
  id: string;
  rol: string;
  estado: string;
}

const esUltimoAdministrador = (objetivo: CuentaObjetivo, administradoresActivos: number) =>
  objetivo.rol === 'administrador' && objetivo.estado === 'activa' && administradoresActivos <= 1;

export function motivoParaNoSuspender(datos: {
  actorId: string;
  objetivo: CuentaObjetivo;
  administradoresActivos: number;
}): MotivoRechazoAdmin | null {
  if (datos.actorId === datos.objetivo.id) return 'no_puede_suspenderse_a_si_mismo';
  if (esUltimoAdministrador(datos.objetivo, datos.administradoresActivos)) {
    return 'ultimo_administrador';
  }
  return null;
}

export function motivoParaNoEliminar(datos: {
  objetivo: CuentaObjetivo;
  administradoresActivos: number;
}): MotivoRechazoAdmin | null {
  return esUltimoAdministrador(datos.objetivo, datos.administradoresActivos)
    ? 'ultimo_administrador'
    : null;
}
