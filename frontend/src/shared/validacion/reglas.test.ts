import { describe, expect, it } from 'vitest';
import casos from '../../../../tests/fixtures/reglas-validacion.json';
import {
  crearEsquemaAnioNacimiento,
  crearEsquemaEmailTutor,
  crearEsquemaTutor,
  esMenorDe14,
  esquemaBusqueda,
  esquemaCarreraId,
  esquemaCiclo,
  esquemaColegio,
  esquemaEmail,
  esquemaModalidad,
  esquemaNombres,
  esquemaNotificaciones,
  esquemaPassword,
  esquemaRol,
  esquemaSede,
  esquemaVersionConsentimiento,
  MENSAJES,
  normalizarCorreo,
  requiereTutor,
  validarContrasena,
} from './reglas';

interface Esquema {
  safeParse(valor: unknown): { success: boolean };
}

/** Cada valor válido pasa y cada inválido falla, igual que en el backend (research R-15). */
function recorrer(
  nombre: string,
  esquema: Esquema,
  grupo: { validos: unknown[]; invalidos: unknown[] },
) {
  describe(nombre, () => {
    it.each(grupo.validos.map((v) => [v]))('acepta %j', (valor) => {
      expect(esquema.safeParse(valor).success).toBe(true);
    });
    it.each(grupo.invalidos.map((v) => [v]))('rechaza %j', (valor) => {
      expect(esquema.safeParse(valor).success).toBe(false);
    });
  });
}

describe('reglas de validación compartidas', () => {
  const { anioActual } = casos;

  recorrer('email', esquemaEmail, casos.email);
  recorrer('password', esquemaPassword, casos.password);
  recorrer('rol', esquemaRol, casos.rol);
  recorrer('anioNacimiento', crearEsquemaAnioNacimiento(anioActual), casos.anioNacimiento);
  recorrer('consentimientos.*Version', esquemaVersionConsentimiento, casos.consentimientoVersion);
  recorrer('nombres', esquemaNombres, casos.nombres);
  recorrer('colegioProcedencia', esquemaColegio, casos.colegioProcedencia);
  recorrer('carreraId', esquemaCarreraId, casos.carreraId);
  recorrer('ciclo', esquemaCiclo, casos.ciclo);
  recorrer('preferencias.modalidad', esquemaModalidad, casos.preferencias.modalidad);
  recorrer('preferencias.sede', esquemaSede, casos.preferencias.sede);
  recorrer('preferencias.notificaciones', esquemaNotificaciones, casos.preferencias.notificaciones);
  recorrer('q', esquemaBusqueda, casos.q);
  recorrer('emailTutor', crearEsquemaEmailTutor(casos.emailTutor.emailUsuario), casos.emailTutor);

  it.each(casos.email.normalizaciones)('normaliza $entrada → $salida', ({ entrada, salida }) => {
    expect(normalizarCorreo(entrada)).toBe(salida);
    expect(esquemaEmail.parse(entrada)).toBe(salida);
  });

  it.each(casos.password.reglas)(
    'marca en vivo las reglas de $valor',
    ({ valor, minimo, letra, numero }) => {
      const incumplidas = validarContrasena(valor);
      expect(incumplidas.includes('minimo')).toBe(!minimo);
      expect(incumplidas.includes('letra')).toBe(!letra);
      expect(incumplidas.includes('numero')).toBe(!numero);
    },
  );

  it('distingue a los menores de 14 y pide tutor de 14 a 17', () => {
    for (const anio of casos.anioNacimiento.menoresDe14)
      expect(esMenorDe14(anio, anioActual)).toBe(true);
    for (const anio of casos.anioNacimiento.requiereTutor)
      expect(requiereTutor(anio, anioActual)).toBe(true);
    for (const anio of casos.anioNacimiento.noRequiereTutor)
      expect(requiereTutor(anio, anioActual)).toBe(false);
  });

  it('un menor de 14 recibe el mensaje amable, no un error genérico', () => {
    const resultado = crearEsquemaAnioNacimiento(anioActual).safeParse(2013);
    expect(resultado.success).toBe(false);
    expect(resultado.error?.issues[0]?.message).toBe(MENSAJES.menorDe14);
  });

  it.each(casos.declaracionTutor.casos)(
    'año $anioNacimiento con declaración $declaracionTutor → válido: $valido',
    ({ anioNacimiento, declaracionTutor, valido }) => {
      const resultado = crearEsquemaTutor(anioActual).safeParse({
        anioNacimiento,
        declaracionTutor,
      });
      expect(resultado.success).toBe(valido);
    },
  );
});
