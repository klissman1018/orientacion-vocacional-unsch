import { describe, expect, it } from 'vitest';
import { nombreParaSaludo } from './saludo';

describe('nombreParaSaludo', () => {
  it('usa el primer nombre del perfil cuando existe, aunque el correo diga otra cosa', () => {
    expect(nombreParaSaludo('María José', 'jperez99@gmail.com')).toBe('María');
    expect(nombreParaSaludo('  Ana  ', 'otro@correo.com')).toBe('Ana');
  });

  it('sin nombre en el perfil, lo deriva de la parte del correo antes de la @', () => {
    expect(nombreParaSaludo(null, 'amelia@gmail.com')).toBe('Amelia');
    expect(nombreParaSaludo(undefined, 'jperez99@gmail.com')).toBe('Jperez');
  });

  it('un nombre vacío o con solo espacios cuenta como sin nombre', () => {
    expect(nombreParaSaludo('', 'amelia@gmail.com')).toBe('Amelia');
    expect(nombreParaSaludo('   ', 'amelia@gmail.com')).toBe('Amelia');
  });

  it('con separadores toma la primera palabra con 2 letras o más', () => {
    expect(nombreParaSaludo(null, 'j.perez@gmail.com')).toBe('Perez');
    expect(nombreParaSaludo(null, 'a_b.luz99@gmail.com')).toBe('Luz');
    expect(nombreParaSaludo(null, 'juan.perez@gmail.com')).toBe('Juan');
    expect(nombreParaSaludo(null, 'maria_lopez@gmail.com')).toBe('Maria');
    expect(nombreParaSaludo(null, 'ana-luz+test@gmail.com')).toBe('Ana');
  });

  it('quita números y símbolos y capitaliza (también con tildes y eñe)', () => {
    expect(nombreParaSaludo(null, 'JOSE2024@gmail.com')).toBe('Jose');
    expect(nombreParaSaludo(null, '99ñandu!@gmail.com')).toBe('Ñandu');
    expect(nombreParaSaludo(null, 'josé@gmail.com')).toBe('José');
  });

  it('si ninguna palabra tiene 2 letras devuelve null (se saluda solo con "¡Hola!")', () => {
    expect(nombreParaSaludo(null, '12345@gmail.com')).toBeNull();
    expect(nombreParaSaludo(null, 'a1@gmail.com')).toBeNull();
    expect(nombreParaSaludo(null, 'j.p_9@gmail.com')).toBeNull();
    expect(nombreParaSaludo(null, '@gmail.com')).toBeNull();
  });
});
