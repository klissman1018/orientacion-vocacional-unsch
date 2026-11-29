import { motivoParaNoEliminar, motivoParaNoSuspender } from './politica-administradores';

const ADMIN = { id: 'a1', rol: 'administrador', estado: 'activa' } as const;
const ORIENTADOR = { id: 'o1', rol: 'orientador', estado: 'activa' } as const;

describe('politica-administradores', () => {
  describe('suspender', () => {
    it('nadie puede suspenderse a sí mismo, aunque haya más administradores', () => {
      expect(
        motivoParaNoSuspender({ actorId: 'a1', objetivo: ADMIN, administradoresActivos: 3 }),
      ).toBe('no_puede_suspenderse_a_si_mismo');
    });

    it('no se suspende al último administrador activo', () => {
      expect(
        motivoParaNoSuspender({ actorId: 'a9', objetivo: ADMIN, administradoresActivos: 1 }),
      ).toBe('ultimo_administrador');
    });

    it('con otro administrador activo, sí se puede', () => {
      expect(
        motivoParaNoSuspender({ actorId: 'a9', objetivo: ADMIN, administradoresActivos: 2 }),
      ).toBeNull();
    });

    it('a un orientador o a un postulante se les suspende sin contar administradores', () => {
      expect(
        motivoParaNoSuspender({ actorId: 'a1', objetivo: ORIENTADOR, administradoresActivos: 1 }),
      ).toBeNull();
      expect(
        motivoParaNoSuspender({
          actorId: 'a1',
          objetivo: { id: 'p1', rol: 'postulante', estado: 'activa' },
          administradoresActivos: 1,
        }),
      ).toBeNull();
    });

    it('un administrador ya suspendido no cuenta como "el último activo"', () => {
      expect(
        motivoParaNoSuspender({
          actorId: 'a9',
          objetivo: { ...ADMIN, estado: 'suspendida' },
          administradoresActivos: 1,
        }),
      ).toBeNull();
    });
  });

  describe('eliminar', () => {
    it('el último administrador activo no puede eliminar su cuenta', () => {
      expect(motivoParaNoEliminar({ objetivo: ADMIN, administradoresActivos: 1 })).toBe(
        'ultimo_administrador',
      );
    });

    it('si hay otro administrador activo, o si no es administrador, sí puede', () => {
      expect(motivoParaNoEliminar({ objetivo: ADMIN, administradoresActivos: 2 })).toBeNull();
      expect(motivoParaNoEliminar({ objetivo: ORIENTADOR, administradoresActivos: 1 })).toBeNull();
    });
  });
});
