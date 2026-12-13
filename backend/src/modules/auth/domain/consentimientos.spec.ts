import {
  consentimientosDeRegistro,
  documentosPendientes,
  requiereDeclaracionTutor,
} from './consentimientos';

const VIGENTES = [
  { tipo: 'terminos', version: 2 },
  { tipo: 'privacidad', version: 1 },
] as const;

describe('documentosPendientes', () => {
  it('devuelve solo los tipos cuya última versión aceptada es menor que la vigente', () => {
    expect(documentosPendientes(VIGENTES, { terminos: 1, privacidad: 1 })).toEqual([
      { tipo: 'terminos', version: 2, versionAceptada: 1 },
    ]);
  });

  it('sin aceptaciones, todo está pendiente y nunca se aceptó ninguna versión', () => {
    expect(documentosPendientes(VIGENTES, {})).toEqual([
      { tipo: 'terminos', version: 2, versionAceptada: null },
      { tipo: 'privacidad', version: 1, versionAceptada: null },
    ]);
  });

  it('distingue, por documento, si ya había aceptado una versión anterior', () => {
    expect(documentosPendientes(VIGENTES, { privacidad: 1 })).toEqual([
      { tipo: 'terminos', version: 2, versionAceptada: null },
    ]);
  });

  it('al día (o con una versión mayor) no hay pendientes', () => {
    expect(documentosPendientes(VIGENTES, { terminos: 2, privacidad: 1 })).toEqual([]);
    expect(documentosPendientes(VIGENTES, { terminos: 3, privacidad: 1 })).toEqual([]);
  });

  it('sin documentos vigentes no hay nada que aceptar', () => {
    expect(documentosPendientes([], {})).toEqual([]);
  });
});

describe('consentimientosDeRegistro', () => {
  const VERSIONES = { terminos: 3, privacidad: 2 };

  it('adulto → términos y privacidad, sin tutor', () => {
    expect(consentimientosDeRegistro('adulto', VERSIONES, 'mama@correo.com')).toEqual([
      { tipo: 'terminos', version: 3, emailTutor: null },
      { tipo: 'privacidad', version: 2, emailTutor: null },
    ]);
  });

  it('de 14 a 17 → también el del tutor, con la versión de la política vigente y su correo', () => {
    expect(consentimientosDeRegistro('requiere_tutor', VERSIONES, 'mama@correo.com')).toEqual([
      { tipo: 'terminos', version: 3, emailTutor: null },
      { tipo: 'privacidad', version: 2, emailTutor: null },
      { tipo: 'tutor', version: 2, emailTutor: 'mama@correo.com' },
    ]);
  });

  it('el correo del tutor es opcional', () => {
    expect(consentimientosDeRegistro('requiere_tutor', VERSIONES)[2]).toEqual({
      tipo: 'tutor',
      version: 2,
      emailTutor: null,
    });
  });

  it.each(['menor_de_14', 'invalido'] as const)('%s no puede registrarse', (evaluacion) => {
    expect(() => consentimientosDeRegistro(evaluacion, VERSIONES)).toThrow();
  });
});

describe('requiereDeclaracionTutor (FR-012 de F05b)', () => {
  const privacidad = [{ tipo: 'privacidad' as const, version: 2 }];
  const terminos = [{ tipo: 'terminos' as const, version: 2 }];

  it.each([
    ['14 años', 2012, true],
    ['17 años', 2009, true],
    ['18 años', 2008, false],
    ['adulto', 1990, false],
  ])('con la privacidad pendiente, %s → %s', (_caso, anio, esperado) => {
    expect(requiereDeclaracionTutor(privacidad, anio, 2026)).toBe(esperado);
  });

  it('quien era menor al registrarse y ya cumplió 18 no la necesita', () => {
    expect(requiereDeclaracionTutor(privacidad, 2008, 2026)).toBe(false);
  });

  it('no la exige si solo cambian los términos', () => {
    expect(requiereDeclaracionTutor(terminos, 2010, 2026)).toBe(false);
  });

  it('no la exige sin año de nacimiento (personal creado por el administrador)', () => {
    expect(requiereDeclaracionTutor(privacidad, null, 2026)).toBe(false);
    expect(requiereDeclaracionTutor(privacidad, undefined, 2026)).toBe(false);
  });
});
