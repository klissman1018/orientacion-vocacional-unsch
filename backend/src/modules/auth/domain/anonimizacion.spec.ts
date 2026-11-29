import { fechaAnonimizacion, planDeAnonimizacion } from './anonimizacion';

const AHORA = new Date('2026-11-29T15:00:00.000Z');

/** `tabla.campo` de cada valor del plan que queda en `NULL`. */
function camposEnNull(plan: ReturnType<typeof planDeAnonimizacion>): string[] {
  return Object.entries(plan).flatMap(([tabla, campos]) =>
    Object.entries(campos as Record<string, unknown>)
      .filter(([, valor]) => valor === null)
      .map(([campo]) => `${tabla}.${campo}`),
  );
}

describe('planDeAnonimizacion', () => {
  const plan = planDeAnonimizacion(AHORA);

  it('pone en NULL exactamente los datos personales y las IP', () => {
    expect(camposEnNull(plan).sort()).toEqual(
      [
        'usuario.email',
        'usuario.passwordHash',
        'perfil.nombres',
        'perfil.apellidos',
        'perfil.anioNacimiento',
        'perfil.colegioProcedencia',
        'perfil.carreraId',
        'perfil.ciclo',
        'consentimiento.emailTutor',
        'consentimiento.ip',
        'auditoria.ip',
      ].sort(),
    );
  });

  it('vacía las preferencias', () => {
    expect(plan.perfil.preferencias).toEqual({});
  });

  it('marca la cuenta como anonimizada con la fecha y el borrado lógico', () => {
    expect(plan.usuario).toMatchObject({
      estado: 'anonimizada',
      anonimizadaAt: AHORA,
      deletedAt: AHORA,
    });
  });

  it('conserva la constancia del consentimiento: no toca tipo, versión ni fecha (FR-032)', () => {
    expect(Object.keys(plan.consentimiento).sort()).toEqual(['emailTutor', 'ip']);
    for (const campo of ['tipo', 'versionDocumento', 'aceptadoAt', 'documentoId']) {
      expect(plan.consentimiento).not.toHaveProperty(campo);
    }
  });

  it('en la auditoría solo borra la IP: conserva el actor y la acción', () => {
    expect(plan.auditoria).toEqual({ ip: null });
  });

  it('no conserva referencias compartidas entre llamadas', () => {
    const otro = planDeAnonimizacion(AHORA);
    expect(otro.perfil.preferencias).not.toBe(plan.perfil.preferencias);
  });
});

describe('fechaAnonimizacion', () => {
  it('suma los días de gracia a la fecha de la solicitud', () => {
    expect(fechaAnonimizacion(AHORA, 7).toISOString()).toBe('2026-12-06T15:00:00.000Z');
  });

  it('usa días exactos de 24 h, sin depender de la zona horaria', () => {
    expect(fechaAnonimizacion(AHORA, 1).getTime() - AHORA.getTime()).toBe(24 * 60 * 60 * 1000);
  });

  it('rechaza un periodo de gracia no positivo', () => {
    expect(() => fechaAnonimizacion(AHORA, 0)).toThrow();
    expect(() => fechaAnonimizacion(AHORA, -1)).toThrow();
  });
});
