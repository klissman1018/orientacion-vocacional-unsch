import request from 'supertest';
import { NOMBRE_COOKIE_REFRESH } from '../src/shared/auth/cookie-refresh';
import { type AppDePrueba, crearApp } from './utils/crear-app';
import { crearUsuario, iniciarSesionComo, PASSWORD_PRUEBAS } from './utils/fabricas';
import { limpiar } from './utils/limpiar';

const ORIGEN = 'http://localhost:5173';

/**
 * Revisión de seguridad final (T165): ninguna respuesta expone el hash de la contraseña, el
 * refresh token (fuera de Set-Cookie) ni el correo de otra persona; CORS sin comodines.
 */
describe('Revisión de seguridad (integración)', () => {
  let prueba: AppDePrueba;

  beforeAll(async () => {
    prueba = await crearApp();
  });

  beforeEach(async () => {
    await limpiar(prueba.prisma, prueba.redis);
  });

  afterAll(async () => {
    await prueba.cerrar();
  });

  /** Cuerpo y cabeceras de la respuesta, salvo Set-Cookie (que sí debe llevar la cookie). */
  const visible = (res: request.Response) => {
    const { 'set-cookie': _cookie, ...cabeceras } = res.headers as Record<string, unknown>;
    return JSON.stringify({ cuerpo: res.body as unknown, cabeceras });
  };

  it('ningún flujo de sesión devuelve el hash, el refresh token ni un correo ajeno', async () => {
    const ajeno = await crearUsuario(prueba.app, { email: 'ajeno@prueba.local' });
    const sesion = await iniciarSesionComo(prueba.app, 'postulante', {
      email: 'titular@prueba.local',
    });
    const auth = { Authorization: `Bearer ${sesion.accessToken}` };

    const login = await request(prueba.servidor)
      .post('/api/v1/auth/login')
      .send({ email: 'titular@prueba.local', password: PASSWORD_PRUEBAS })
      .expect(200);
    const cookieLogin = (login.headers['set-cookie'] as unknown as string[])[0].split(';')[0];
    const refreshLogin = cookieLogin.slice(NOMBRE_COOKIE_REFRESH.length + 1);

    const respuestas = [
      login,
      await request(prueba.servidor).get('/api/v1/auth/sesion').set(auth),
      await request(prueba.servidor).get('/api/v1/perfil').set(auth),
      await request(prueba.servidor)
        .post('/api/v1/auth/refresh')
        .set('Origin', ORIGEN)
        .set('Cookie', cookieLogin),
      // Errores: credenciales y correo ajeno.
      await request(prueba.servidor)
        .post('/api/v1/auth/login')
        .send({ email: 'ajeno@prueba.local', password: 'incorrecta9' }),
      await request(prueba.servidor)
        .post('/api/v1/auth/registro')
        .send({
          rol: 'postulante',
          email: 'ajeno@prueba.local',
          password: 'clave1234',
          anioNacimiento: 2000,
          consentimientos: { terminosVersion: 1, privacidadVersion: 1 },
        }),
    ];

    const hashes = [sesion.usuario.passwordHash!, ajeno.usuario.passwordHash!];
    for (const res of respuestas) {
      const texto = visible(res);
      expect(texto).not.toMatch(/passwordHash|password_hash|\$2[aby]\$/);
      for (const hash of hashes) expect(texto).not.toContain(hash);
      expect(texto).not.toContain(refreshLogin);
      expect(texto).not.toContain(sesion.refreshToken);
      expect(texto).not.toContain('ajeno@prueba.local');
    }
    // El registro con un correo ajeno responde 409 sin repetir el correo.
    expect(respuestas.at(-1)!.status).toBe(409);
  });

  it('CORS solo responde a los orígenes de la lista y nunca con "*"', async () => {
    const permitido = await request(prueba.servidor)
      .options('/api/v1/auth/login')
      .set('Origin', ORIGEN)
      .set('Access-Control-Request-Method', 'POST');
    expect(permitido.headers['access-control-allow-origin']).toBe(ORIGEN);
    expect(permitido.headers['access-control-allow-credentials']).toBe('true');

    const ajeno = await request(prueba.servidor)
      .options('/api/v1/auth/login')
      .set('Origin', 'https://sitio-malicioso.test')
      .set('Access-Control-Request-Method', 'POST');
    expect(ajeno.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('/auth/refresh rechaza un Origin que no está en la lista (CSRF)', async () => {
    const sesion = await iniciarSesionComo(prueba.app, 'postulante');
    const res = await request(prueba.servidor)
      .post('/api/v1/auth/refresh')
      .set('Origin', 'https://sitio-malicioso.test')
      .set('Cookie', sesion.cookie)
      .expect(403);
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  it('la cookie rt del login lleva HttpOnly, SameSite=Strict, Path=/api/v1/auth y Max-Age', async () => {
    const { usuario } = await crearUsuario(prueba.app);
    const res = await request(prueba.servidor)
      .post('/api/v1/auth/login')
      .send({ email: usuario.email, password: PASSWORD_PRUEBAS })
      .expect(200);
    const cookie = (res.headers['set-cookie'] as unknown as string[])[0];
    expect(cookie).toMatch(/^rt=[^;]+;/);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Strict');
    expect(cookie).toContain('Path=/api/v1/auth');
    expect(cookie).toContain('Max-Age=604800');
    // Secure se omite solo porque las pruebas usan COOKIE_SECURE=false (HTTP local); en
    // producción la configuración no arranca sin él (configuracion.spec.ts).
  });
});
