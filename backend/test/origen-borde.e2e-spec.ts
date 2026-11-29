import request from 'supertest';
import { type AppDePrueba, crearApp } from './utils/crear-app';
import { crearUsuario, PASSWORD_PRUEBAS } from './utils/fabricas';
import { limpiar } from './utils/limpiar';

const SECRETO = 'secreto-de-origen-de-pruebas-0123456789';
const RUTA_PUBLICA = '/api/v1/carreras/opciones?universidad=unsch';
const LOGIN = '/api/v1/auth/login';
const CORREO = 'bloqueo.borde@prueba.local';

/**
 * Protección del origen e IP del cliente detrás de Cloudflare (F02, research R-11, FR-020 y
 * FR-026): la API solo atiende lo que trae `X-Origen-Borde` y toma la IP de `CF-Connecting-IP`.
 */
describe('Origen del borde e IP del cliente (integración)', () => {
  let prueba: AppDePrueba;

  beforeAll(async () => {
    process.env.ORIGEN_BORDE_SECRETO = SECRETO;
    process.env.IP_CLIENTE_CABECERA = 'cf-connecting-ip';
    prueba = await crearApp();
  });

  beforeEach(async () => {
    await limpiar(prueba.prisma, prueba.redis);
  });

  afterAll(async () => {
    await prueba.cerrar();
    delete process.env.ORIGEN_BORDE_SECRETO;
    delete process.env.IP_CLIENTE_CABECERA;
  });

  it('sin la cabecera de origen → 403 origen_no_permitido', async () => {
    const res = await request(prueba.servidor).get(RUTA_PUBLICA).expect(403);
    expect(res.headers['content-type']).toMatch(/application\/problem\+json/);
    expect(res.body).toMatchObject({ code: 'origen_no_permitido', status: 403 });
    expect(JSON.stringify(res.body)).not.toContain(SECRETO);
  });

  it('con un valor incorrecto → 403', async () => {
    await request(prueba.servidor)
      .get(RUTA_PUBLICA)
      .set('X-Origen-Borde', 'x'.repeat(40))
      .expect(403);
  });

  it('con la cabecera de origen → 200', async () => {
    await request(prueba.servidor).get(RUTA_PUBLICA).set('X-Origen-Borde', SECRETO).expect(200);
  });

  it('/health responde 200 sin la cabecera (healthcheck de Railway)', async () => {
    await request(prueba.servidor).get('/health').expect(200);
  });

  describe('bloqueo por intentos con la IP del borde', () => {
    beforeEach(async () => {
      await crearUsuario(prueba.app, { email: CORREO });
    });

    const ingresar = (password: string, cabeceras: Record<string, string>) => {
      let peticion = request(prueba.servidor).post(LOGIN);
      for (const [nombre, valor] of Object.entries(cabeceras))
        peticion = peticion.set(nombre, valor);
      return peticion.send({ email: CORREO, password });
    };

    it('5 fallos con el mismo CF-Connecting-IP y distintas X-Forwarded-For bloquean el par correo + IP', async () => {
      for (let i = 0; i < 5; i += 1) {
        await ingresar('incorrecta9', {
          'X-Origen-Borde': SECRETO,
          'CF-Connecting-IP': '200.48.10.1',
          'X-Forwarded-For': `10.99.0.${i + 1}`,
        }).expect(401);
      }
      const bloqueado = await ingresar(PASSWORD_PRUEBAS, {
        'X-Origen-Borde': SECRETO,
        'CF-Connecting-IP': '200.48.10.1',
        'X-Forwarded-For': '10.99.0.50',
      }).expect(429);
      expect(bloqueado.body.code).toBe('cuenta_bloqueada_temporalmente');

      // Desde otra IP real, la misma cuenta sigue pudiendo entrar.
      await ingresar(PASSWORD_PRUEBAS, {
        'X-Origen-Borde': SECRETO,
        'CF-Connecting-IP': '200.48.10.2',
      }).expect(200);
    });

    it('un CF-Connecting-IP falso sin la cabecera de origen no cambia la IP (y se rechaza)', async () => {
      await ingresar('incorrecta9', { 'CF-Connecting-IP': '200.48.10.3' }).expect(403);
      expect(await prueba.redis.cliente.keys('login:*200.48.10.3*')).toEqual([]);
    });
  });
});
