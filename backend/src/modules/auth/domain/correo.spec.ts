import { leerReglasValidacion } from '../../../../test/fixtures/reglas-validacion';
import { esCorreoValido, normalizarCorreo } from './correo';

const { email } = leerReglasValidacion();

describe('correo', () => {
  it.each(email.normalizaciones)('normaliza $entrada → $salida', ({ entrada, salida }) => {
    expect(normalizarCorreo(entrada)).toBe(salida);
  });

  it.each(email.validos)('acepta %j tras normalizar', (valor) => {
    expect(esCorreoValido(normalizarCorreo(valor))).toBe(true);
  });

  it.each(email.invalidos)('rechaza %j', (valor) => {
    expect(esCorreoValido(normalizarCorreo(valor))).toBe(false);
  });

  it('rechaza más de 254 caracteres', () => {
    const largo = `${'a'.repeat(64)}@${'b'.repeat(63)}.${'c'.repeat(63)}.${'d'.repeat(59)}.pe`;
    expect(largo).toHaveLength(255);
    expect(esCorreoValido(largo)).toBe(false);
  });

  it('rechaza una parte local de más de 64 caracteres', () => {
    expect(esCorreoValido(`${'a'.repeat(65)}@correo.com`)).toBe(false);
  });
});
