import { Writable } from 'node:stream';
import pino from 'pino';
import { CENSURA, ocultarCamposSensibles, opcionesPinoBase } from './redaccion';

function crearLoggerEnMemoria(): { logger: pino.Logger; lineas: string[] } {
  const lineas: string[] = [];
  const destino = new Writable({
    write(trozo: Buffer, _codificacion, listo) {
      lineas.push(trozo.toString());
      listo();
    },
  });
  return { logger: pino(opcionesPinoBase('info'), destino), lineas };
}

describe('redacción de logs', () => {
  const PASSWORD = 'clave-secreta-1234';
  const EMAIL = 'ana.quispe@correo.com';
  const COOKIE = 'rt=token-de-refresh-muy-secreto';

  it('un log con password, email y una cookie no contiene esos valores', () => {
    const { logger, lineas } = crearLoggerEnMemoria();

    logger.info(
      {
        req: { method: 'POST', url: '/api/v1/auth/login', headers: { cookie: COOKIE } },
        body: { email: EMAIL, password: PASSWORD },
        tutor: { emailTutor: 'mama@correo.com' },
        admin: { passwordTemporal: 'Temporal123' },
      },
      'intento de inicio de sesión',
    );

    const salida = lineas.join('');
    expect(salida).not.toContain(PASSWORD);
    expect(salida).not.toContain(EMAIL);
    expect(salida).not.toContain(COOKIE);
    expect(salida).not.toContain('mama@correo.com');
    expect(salida).not.toContain('Temporal123');
    expect(salida).toContain(CENSURA);
    expect(salida).toContain('intento de inicio de sesión');
  });

  it('oculta las cabeceras authorization y set-cookie', () => {
    const { logger, lineas } = crearLoggerEnMemoria();
    logger.info({
      req: { headers: { authorization: 'Bearer abc.def.ghi' } },
      res: { headers: { 'set-cookie': COOKIE } },
    });
    const salida = lineas.join('');
    expect(salida).not.toContain('abc.def.ghi');
    expect(salida).not.toContain(COOKIE);
  });

  it('conserva emailHash y los campos no sensibles', () => {
    const resultado = ocultarCamposSensibles({
      cambios: { emailHash: 'a1b2', fallosUltimaHora: 51 },
      rol: 'postulante',
    });
    expect(resultado).toEqual({
      cambios: { emailHash: 'a1b2', fallosUltimaHora: 51 },
      rol: 'postulante',
    });
  });

  it('recorre arreglos y tolera referencias circulares', () => {
    const circular: Record<string, unknown> = { email: EMAIL };
    circular.yo = circular;
    const resultado = ocultarCamposSensibles({ lista: [{ password: PASSWORD }], circular });
    expect(JSON.stringify(resultado.lista)).not.toContain(PASSWORD);
    expect((resultado.circular as Record<string, unknown>).email).toBe(CENSURA);
  });
});
