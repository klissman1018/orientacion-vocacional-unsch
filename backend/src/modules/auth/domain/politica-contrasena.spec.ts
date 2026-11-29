import { leerReglasValidacion } from '../../../../test/fixtures/reglas-validacion';
import { esContrasenaValida, validarContrasena } from './politica-contrasena';

const { password } = leerReglasValidacion();

describe('politica-contrasena', () => {
  it.each(password.validos)('acepta %j', (valor) => {
    expect(validarContrasena(valor)).toEqual([]);
    expect(esContrasenaValida(valor)).toBe(true);
  });

  it.each(password.invalidos)('rechaza %j', (valor) => {
    expect(validarContrasena(valor).length).toBeGreaterThan(0);
    expect(esContrasenaValida(valor)).toBe(false);
  });

  it.each(password.reglas)(
    'marca las reglas incumplidas de $valor',
    ({ valor, minimo, letra, numero }) => {
      const incumplidas = validarContrasena(valor);
      expect(incumplidas.includes('minimo')).toBe(!minimo);
      expect(incumplidas.includes('letra')).toBe(!letra);
      expect(incumplidas.includes('numero')).toBe(!numero);
    },
  );

  it('cuenta el límite de 72 en bytes UTF-8, no en caracteres', () => {
    expect(validarContrasena('ñ'.repeat(35) + '1')).toEqual([]); // 71 bytes
    expect(validarContrasena('ñ'.repeat(36) + '1')).toEqual(['maximoBytes']); // 73 bytes
  });

  it('acepta letras y números de cualquier alfabeto (clases Unicode L y N)', () => {
    expect(validarContrasena('ÁéÍóÚñ٣٤')).toEqual([]);
  });
});
