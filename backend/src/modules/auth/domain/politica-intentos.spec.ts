import {
  type ConfigIntentos,
  decidir,
  type EstadoIntentos,
  SIN_FALLOS,
  trasExito,
} from './politica-intentos';

const CONFIG: ConfigIntentos = {
  parMax: 5,
  ipMax: 20,
  emailMaxHora: 50,
  bloqueoSeg: 900,
  retrasoMs: 2000,
};

const estado = (cambios: Partial<EstadoIntentos> = {}): EstadoIntentos => ({
  ...SIN_FALLOS,
  ...cambios,
});

describe('decidir (límites de intentos fallidos, research R-06)', () => {
  it('sin fallos: ni bloqueo ni retraso', () => {
    expect(decidir(estado(), CONFIG)).toEqual({
      bloqueado: false,
      retryAfterSeg: 0,
      retrasoMs: 0,
      alerta: false,
    });
  });

  it('par correo + IP con 4 fallos todavía no bloquea', () => {
    expect(decidir(estado({ falloPar: 4, falloIp: 4, falloEmail: 4 }), CONFIG).bloqueado).toBe(
      false,
    );
  });

  it('par correo + IP con 5 fallos → bloqueo de 900 s', () => {
    const decision = decidir(estado({ falloPar: 5, falloIp: 5, falloEmail: 5 }), CONFIG);
    expect(decision).toMatchObject({ bloqueado: true, retryAfterSeg: 900, retrasoMs: 0 });
  });

  it('con el bloqueo del par activo, Retry-After es lo que le queda', () => {
    const decision = decidir(estado({ falloPar: 5, bloqueoPar: 312 }), CONFIG);
    expect(decision).toMatchObject({ bloqueado: true, retryAfterSeg: 312 });
  });

  it('IP con 20 fallos en total (entre muchos correos) → bloqueo de 900 s', () => {
    const decision = decidir(estado({ falloPar: 1, falloIp: 20, falloEmail: 1 }), CONFIG);
    expect(decision).toMatchObject({ bloqueado: true, retryAfterSeg: 900 });
  });

  it('con ambos bloqueos activos, Retry-After es el mayor', () => {
    const decision = decidir(estado({ bloqueoPar: 100, bloqueoIp: 700 }), CONFIG);
    expect(decision.retryAfterSeg).toBe(700);
  });

  it('correo con 50 fallos en 3600 s → retrasoMs = 2000 y alerta, SIN bloqueo', () => {
    const decision = decidir(estado({ falloPar: 0, falloIp: 0, falloEmail: 50 }), CONFIG);
    expect(decision).toEqual({ bloqueado: false, retryAfterSeg: 0, retrasoMs: 2000, alerta: true });
  });

  it('el correo nunca bloquea por sí solo, aunque tenga muchísimos fallos', () => {
    expect(decidir(estado({ falloEmail: 10_000 }), CONFIG).bloqueado).toBe(false);
  });

  it('con 49 fallos por correo no hay retraso ni alerta', () => {
    expect(decidir(estado({ falloEmail: 49 }), CONFIG)).toMatchObject({
      retrasoMs: 0,
      alerta: false,
    });
  });

  it('lee los umbrales de la configuración', () => {
    const estricta = { ...CONFIG, parMax: 2, bloqueoSeg: 60, retrasoMs: 500, emailMaxHora: 3 };
    expect(decidir(estado({ falloPar: 2 }), estricta)).toMatchObject({
      bloqueado: true,
      retryAfterSeg: 60,
    });
    expect(decidir(estado({ falloEmail: 3 }), estricta).retrasoMs).toBe(500);
  });
});

describe('trasExito', () => {
  it('un éxito reinicia el par, resta su aporte a la IP y conserva el contador por correo', () => {
    const despues = trasExito(
      estado({ falloPar: 4, falloIp: 9, falloEmail: 51, bloqueoPar: null, bloqueoIp: null }),
    );
    expect(despues).toEqual({
      falloPar: 0,
      falloIp: 5,
      falloEmail: 51,
      bloqueoPar: null,
      bloqueoIp: null,
    });
    // El ataque por correo sigue detectándose: el titular sigue con el retraso.
    expect(decidir(despues, CONFIG)).toMatchObject({ bloqueado: false, retrasoMs: 2000 });
  });

  it('no deja el contador de la IP en negativo y no quita su bloqueo', () => {
    expect(trasExito(estado({ falloPar: 3, falloIp: 1, bloqueoIp: 400 }))).toMatchObject({
      falloIp: 0,
      bloqueoIp: 400,
    });
  });
});
