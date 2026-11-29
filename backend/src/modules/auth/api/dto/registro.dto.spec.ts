import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { leerReglasValidacion } from '../../../../../test/fixtures/reglas-validacion';
import { RegistroDto } from './registro.dto';

const casos = leerReglasValidacion() as ReturnType<typeof leerReglasValidacion> & {
  consentimientoVersion: { validos: unknown[]; invalidos: unknown[] };
  emailTutor: { emailUsuario: string; validos: unknown[]; invalidos: unknown[] };
};

const BASE = {
  rol: 'postulante',
  email: 'ana@correo.com',
  password: 'clave1234',
  anioNacimiento: 2008,
  consentimientos: { terminosVersion: 1, privacidadVersion: 1 },
};

/** Campos con error al validar el DTO (con las mismas transformaciones que el ValidationPipe). */
function camposConError(cuerpo: Record<string, unknown>): string[] {
  const dto = plainToInstance(RegistroDto, cuerpo);
  return validateSync(dto, { whitelist: true, forbidNonWhitelisted: true }).flatMap((e) =>
    e.children?.length ? e.children.map((h) => `${e.property}.${h.property}`) : [e.property],
  );
}

/** Mismos casos que los esquemas Zod del frontend (research R-15). */
describe('RegistroDto con los casos compartidos', () => {
  it('el cuerpo base es válido', () => {
    expect(camposConError(BASE)).toEqual([]);
  });

  it.each(casos.email.validos)('email %j es válido', (email) => {
    expect(camposConError({ ...BASE, email })).toEqual([]);
  });

  it.each(casos.email.invalidos)('email %j es inválido', (email) => {
    expect(camposConError({ ...BASE, email })).toContain('email');
  });

  it.each(casos.password.validos)('password %j es válido', (password) => {
    expect(camposConError({ ...BASE, password })).toEqual([]);
  });

  it.each(casos.password.invalidos)('password %j es inválido', (password) => {
    expect(camposConError({ ...BASE, password })).toContain('password');
  });

  it.each(casos.consentimientoVersion.validos)('versión %j es válida', (version) => {
    const cuerpo = { ...BASE, consentimientos: { terminosVersion: version, privacidadVersion: 1 } };
    expect(camposConError(cuerpo)).toEqual([]);
  });

  it.each(casos.consentimientoVersion.invalidos)('versión %j es inválida', (version) => {
    const cuerpo = { ...BASE, consentimientos: { terminosVersion: version, privacidadVersion: 1 } };
    expect(camposConError(cuerpo)).toContain('consentimientos.terminosVersion');
  });

  it('emailTutor: vacío o ausente es válido; con formato malo, no (la igualdad la revisa el servicio)', () => {
    for (const emailTutor of [null, '', 'tutor@correo.com', 'Papa.Quispe@Gmail.com']) {
      expect(camposConError({ ...BASE, emailTutor })).toEqual([]);
    }
    for (const emailTutor of ['tutor@', 'no-es-correo']) {
      expect(camposConError({ ...BASE, emailTutor })).toContain('emailTutor');
    }
  });

  it('el año debe ser entero: texto y decimales se rechazan (el rango lo evalúa el servicio)', () => {
    expect(camposConError({ ...BASE, anioNacimiento: '2010' })).toContain('anioNacimiento');
    expect(camposConError({ ...BASE, anioNacimiento: 2010.5 })).toContain('anioNacimiento');
  });

  it('rechaza campos que no se piden (DNI, dirección, teléfono)', () => {
    expect(camposConError({ ...BASE, dni: '12345678', telefono: '999', direccion: 'x' })).toEqual(
      expect.arrayContaining(['dni', 'telefono', 'direccion']),
    );
  });
});
