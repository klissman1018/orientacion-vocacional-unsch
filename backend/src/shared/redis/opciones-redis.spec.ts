import { estrategiaReconexion, opcionesDesdeUrl } from './opciones-redis';

describe('opcionesDesdeUrl', () => {
  it('convierte la URL en host, puerto, credenciales y base', () => {
    expect(
      opcionesDesdeUrl('redis://usuario:cla%40ve@redis.railway.internal:6380/2'),
    ).toMatchObject({
      host: 'redis.railway.internal',
      port: 6380,
      username: 'usuario',
      password: 'cla@ve',
      db: 2,
      tls: undefined,
    });
    expect(opcionesDesdeUrl('rediss://localhost').tls).toEqual({});
  });

  it('usa family 0 por defecto, para resolver la red privada de Railway por IPv4 o IPv6 (R-04)', () => {
    expect(opcionesDesdeUrl('redis://redis.railway.internal:6379').family).toBe(0);
  });

  it('respeta family si viene en REDIS_URL', () => {
    expect(opcionesDesdeUrl('redis://redis.railway.internal:6379?family=0').family).toBe(0);
    expect(opcionesDesdeUrl('redis://redis.railway.internal:6379?family=6').family).toBe(6);
    expect(opcionesDesdeUrl('redis://localhost:6379/1?family=4').family).toBe(4);
  });

  it('ignora un family inválido y vuelve a 0', () => {
    expect(opcionesDesdeUrl('redis://localhost:6379?family=x').family).toBe(0);
    expect(opcionesDesdeUrl('redis://localhost:6379?family=5').family).toBe(0);
  });

  it('el reintento crece y se limita a 5 s', () => {
    expect(estrategiaReconexion(0)).toBe(100);
    expect(estrategiaReconexion(20)).toBe(5000);
  });
});
