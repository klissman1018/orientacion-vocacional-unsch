import { Prisma } from '@prisma/client';
import { errorSeguro } from './error-seguro';

const DATOS = 'ana@correo.com $2b$12$abcdefghijklmnopqrstuv';

describe('errorSeguro (T165)', () => {
  it('quita el mensaje de un error de validación de Prisma, que incluye los datos de la consulta', () => {
    const original = new Prisma.PrismaClientValidationError(
      `Invalid prisma.usuario.create() invocation:\n{ data: { email: "${DATOS}" } }`,
      { clientVersion: '6.19.3' },
    );
    const seguro = errorSeguro(original) as Error;

    expect(seguro).toBeInstanceOf(Error);
    expect(seguro.name).toBe('PrismaClientValidationError');
    expect(`${seguro.message}\n${seguro.stack}`).not.toContain('ana@correo.com');
    expect(seguro.stack).not.toContain('$2b$');
    expect(seguro.stack).toMatch(/\n\s+at /);
  });

  it('conserva el código de un error conocido de Prisma, sin su mensaje', () => {
    const original = new Prisma.PrismaClientKnownRequestError(`Falló con ${DATOS}`, {
      code: 'P2025',
      clientVersion: '6.19.3',
    });
    const seguro = errorSeguro(original) as Error;
    expect(seguro.message).toContain('P2025');
    expect(seguro.message).not.toContain('ana@correo.com');
  });

  it('deja intactos los demás errores', () => {
    const otro = new Error('Algo falló');
    expect(errorSeguro(otro)).toBe(otro);
    expect(errorSeguro('texto')).toBe('texto');
  });
});
