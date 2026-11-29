import {
  esRolRegistrable,
  puedeTransicionar,
  ROLES_TODOS,
  rolesRegistrables,
} from './politica-roles';

describe('politica-roles', () => {
  it('los cuatro roles del sistema', () => {
    expect([...ROLES_TODOS].sort()).toEqual(
      ['administrador', 'estudiante', 'orientador', 'postulante'].sort(),
    );
  });

  it('solo postulante y estudiante se registran solos', () => {
    expect([...rolesRegistrables].sort()).toEqual(['estudiante', 'postulante']);
    expect(esRolRegistrable('postulante')).toBe(true);
    expect(esRolRegistrable('estudiante')).toBe(true);
    for (const rol of ['orientador', 'administrador', 'ADMINISTRADOR', '', 'mentor']) {
      expect(esRolRegistrable(rol)).toBe(false);
    }
  });

  it('la única transición permitida es postulante → estudiante', () => {
    const permitidas: string[] = [];
    for (const desde of ROLES_TODOS) {
      for (const hacia of ROLES_TODOS) {
        if (puedeTransicionar(desde, hacia)) permitidas.push(`${desde}→${hacia}`);
      }
    }
    expect(permitidas).toEqual(['postulante→estudiante']);
  });

  it('quedarse en el mismo rol no es una transición', () => {
    expect(puedeTransicionar('estudiante', 'estudiante')).toBe(false);
  });
});
