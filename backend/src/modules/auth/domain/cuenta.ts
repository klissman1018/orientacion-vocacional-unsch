/** Máquina de estados de la cuenta (data-model.md, *Máquina de estados de la cuenta*). */
export const ESTADOS_CUENTA = [
  'activa',
  'suspendida',
  'pendiente_eliminacion',
  'anonimizada',
] as const;
export type EstadoCuenta = (typeof ESTADOS_CUENTA)[number];

export const ACCIONES_CUENTA = [
  'suspender',
  'reactivar',
  'solicitarEliminacion',
  'cancelarEliminacion',
  'anonimizar',
] as const;
export type AccionCuenta = (typeof ACCIONES_CUENTA)[number];

const TRANSICIONES: Record<AccionCuenta, Partial<Record<EstadoCuenta, EstadoCuenta>>> = {
  suspender: { activa: 'suspendida' },
  reactivar: { suspendida: 'activa' },
  // Una cuenta suspendida no puede pedir su eliminación: no puede iniciar sesión.
  solicitarEliminacion: { activa: 'pendiente_eliminacion' },
  cancelarEliminacion: { pendiente_eliminacion: 'activa' },
  anonimizar: { pendiente_eliminacion: 'anonimizada' },
};

/** Estado al que lleva la acción, o `null` si la transición no está permitida. */
export function transicionar(estado: EstadoCuenta, accion: AccionCuenta): EstadoCuenta | null {
  return TRANSICIONES[accion][estado] ?? null;
}
