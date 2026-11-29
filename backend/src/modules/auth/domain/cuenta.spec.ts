import {
  type AccionCuenta,
  ACCIONES_CUENTA,
  ESTADOS_CUENTA,
  type EstadoCuenta,
  transicionar,
} from './cuenta';

/** Las transiciones válidas de la máquina de estados (data-model.md). */
const VALIDAS: Record<string, EstadoCuenta> = {
  'activa+suspender': 'suspendida',
  'suspendida+reactivar': 'activa',
  'activa+solicitarEliminacion': 'pendiente_eliminacion',
  'pendiente_eliminacion+cancelarEliminacion': 'activa',
  'pendiente_eliminacion+anonimizar': 'anonimizada',
};

describe('transicionar (máquina de estados de la cuenta)', () => {
  it.each(Object.entries(VALIDAS))('%s → %s', (clave, destino) => {
    const [estado, accion] = clave.split('+') as [EstadoCuenta, AccionCuenta];
    expect(transicionar(estado, accion)).toBe(destino);
  });

  it('todas las demás combinaciones de estado y acción son inválidas (null)', () => {
    const invalidas: string[] = [];
    for (const estado of ESTADOS_CUENTA) {
      for (const accion of ACCIONES_CUENTA) {
        const clave = `${estado}+${accion}`;
        if (clave in VALIDAS) continue;
        expect({ clave, destino: transicionar(estado, accion) }).toEqual({ clave, destino: null });
        invalidas.push(clave);
      }
    }
    expect(invalidas).toHaveLength(ESTADOS_CUENTA.length * ACCIONES_CUENTA.length - 5);
  });

  it('anonimizada es final: ninguna acción la saca de ahí', () => {
    for (const accion of ACCIONES_CUENTA) expect(transicionar('anonimizada', accion)).toBeNull();
  });

  it('una cuenta suspendida no puede solicitar su eliminación (no puede iniciar sesión)', () => {
    expect(transicionar('suspendida', 'solicitarEliminacion')).toBeNull();
  });
});
