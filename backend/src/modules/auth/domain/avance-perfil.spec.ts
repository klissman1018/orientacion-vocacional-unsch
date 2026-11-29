import { calcularAvance, type PerfilParaAvance } from './avance-perfil';

const PREFERENCIAS_COMPLETAS = { modalidad: 'presencial', sede: 'huamanga', notificaciones: true };

describe('calcularAvance', () => {
  it('postulante con solo los nombres → 25 % y los faltantes correctos', () => {
    expect(calcularAvance('postulante', { nombres: 'Ana' })).toEqual({
      porcentaje: 25,
      faltantes: ['apellidos', 'colegioProcedencia', 'preferencias'],
    });
  });

  it('postulante completo → 100 %', () => {
    const perfil: PerfilParaAvance = {
      nombres: 'Ana',
      apellidos: 'Quispe',
      colegioProcedencia: 'IE Mariscal Cáceres',
      preferencias: PREFERENCIAS_COMPLETAS,
    };
    expect(calcularAvance('postulante', perfil)).toEqual({ porcentaje: 100, faltantes: [] });
  });

  it('estudiante completo → 100 %', () => {
    const perfil: PerfilParaAvance = {
      nombres: 'Luis',
      apellidos: 'Huamán',
      carreraId: '0192f6a0-7b3c-7d4e-8f5a-1b2c3d4e5f60',
      ciclo: 3,
      preferencias: PREFERENCIAS_COMPLETAS,
    };
    expect(calcularAvance('estudiante', perfil)).toEqual({ porcentaje: 100, faltantes: [] });
  });

  it('estudiante vacío → 0 % con sus 5 campos', () => {
    expect(calcularAvance('estudiante', {})).toEqual({
      porcentaje: 0,
      faltantes: ['nombres', 'apellidos', 'carreraId', 'ciclo', 'preferencias'],
    });
  });

  it('las preferencias sin sede cuentan como incompletas', () => {
    const avance = calcularAvance('postulante', {
      nombres: 'Ana',
      apellidos: 'Quispe',
      colegioProcedencia: 'IE 38001',
      preferencias: { modalidad: 'presencial', notificaciones: true },
    });
    expect(avance).toEqual({ porcentaje: 75, faltantes: ['preferencias'] });
  });

  it('los textos vacíos o solo con espacios cuentan como faltantes', () => {
    expect(calcularAvance('postulante', { nombres: '   ', apellidos: '' })?.faltantes).toEqual([
      'nombres',
      'apellidos',
      'colegioProcedencia',
      'preferencias',
    ]);
  });

  it('el colegio no cuenta para el estudiante ni la carrera para el postulante', () => {
    expect(calcularAvance('estudiante', { colegioProcedencia: 'IE 1' })?.porcentaje).toBe(0);
    expect(calcularAvance('postulante', { carreraId: 'x', ciclo: 2 })?.porcentaje).toBe(0);
  });

  it.each(['orientador', 'administrador'] as const)('%s → null', (rol) => {
    expect(calcularAvance(rol, { nombres: 'Rosa' })).toBeNull();
  });
});
