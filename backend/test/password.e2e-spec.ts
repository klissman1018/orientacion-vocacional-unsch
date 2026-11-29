import bcrypt from 'bcrypt';
import request from 'supertest';
import { NOMBRE_COOKIE_REFRESH } from '../src/shared/auth/cookie-refresh';
import { SesionService } from '../src/modules/auth/application/sesion.service';
import { type AppDePrueba, crearApp } from './utils/crear-app';
import { iniciarSesionComo, PASSWORD_PRUEBAS } from './utils/fabricas';
import { limpiar } from './utils/limpiar';

const RUTA = '/api/v1/auth/password';
const ORIGEN = 'http://localhost:5173';

describe('PUT /auth/password (integración)', () => {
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

  const cambiar = (accessToken: string, actual: string, nueva: string) =>
    request(prueba.servidor)
      .put(RUTA)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ actual, nueva });

  const verSesion = (accessToken: string) =>
    request(prueba.servidor)
      .get('/api/v1/auth/sesion')
      .set('Authorization', `Bearer ${accessToken}`);

  const refrescar = (refreshToken: string) =>
    request(prueba.servidor)
      .post('/api/v1/auth/refresh')
      .set('Origin', ORIGEN)
      .set('Cookie', `${NOMBRE_COOKIE_REFRESH}=${refreshToken}`);

  it('con la contraseña actual incorrecta → 422 password_actual_incorrecta', async () => {
    const sesion = await iniciarSesionComo(prueba.app, 'postulante');
    const res = await cambiar(sesion.accessToken, 'noesesta1', 'nuevaClave2026').expect(422);
    expect(res.body.code).toBe('password_actual_incorrecta');
  });

  it('igual a la actual → 422 password_igual_a_actual', async () => {
    const sesion = await iniciarSesionComo(prueba.app, 'postulante');
    const res = await cambiar(sesion.accessToken, PASSWORD_PRUEBAS, PASSWORD_PRUEBAS).expect(422);
    expect(res.body.code).toBe('password_igual_a_actual');
  });

  it('una nueva que no cumple la política → 422 validacion', async () => {
    const sesion = await iniciarSesionComo(prueba.app, 'postulante');
    const res = await cambiar(sesion.accessToken, PASSWORD_PRUEBAS, 'solotexto').expect(422);
    expect(res.body.code).toBe('validacion');
    expect(res.body.errors).toEqual(
      expect.arrayContaining([expect.objectContaining({ campo: 'nueva' })]),
    );
  });

  it('correcta → 204; la otra sesión queda revocada, la actual sigue y se registra cambio_password', async () => {
    const actual = await iniciarSesionComo(prueba.app, 'estudiante');
    // Segunda sesión del mismo usuario (otro dispositivo).
    const otra = await prueba.app.get(SesionService).abrirSesion(actual.usuario.id, 'otro');

    await cambiar(actual.accessToken, PASSWORD_PRUEBAS, 'nuevaClave2026').expect(204);

    // La sesión actual sigue: su access token y su refresh token.
    await verSesion(actual.accessToken).expect(200);
    await refrescar(actual.refreshToken).expect(200);

    // La otra sesión queda revocada al instante.
    await verSesion(otra.sesion.accessToken).expect(401);
    await refrescar(otra.refreshToken).expect(401);
    const revocados = await prueba.prisma.refreshToken.findMany({ where: { familiaId: otra.sid } });
    expect(revocados.every((t) => t.revocadoMotivo === 'cambio_password')).toBe(true);

    const usuario = await prueba.prisma.usuario.findUniqueOrThrow({
      where: { id: actual.usuario.id },
    });
    expect(await bcrypt.compare('nuevaClave2026', usuario.passwordHash!)).toBe(true);
    expect(await prueba.prisma.auditoria.count({ where: { accion: 'cambio_password' } })).toBe(1);

    // Con la contraseña nueva se puede ingresar; con la anterior, no.
    const login = (password: string) =>
      request(prueba.servidor).post('/api/v1/auth/login').send({ email: usuario.email, password });
    await login(PASSWORD_PRUEBAS).expect(401);
    await login('nuevaClave2026').expect(200);
  });

  it('con debe_cambiar_password se permite, lo apaga y la renovación ya no lo trae', async () => {
    const sesion = await iniciarSesionComo(prueba.app, 'administrador', {
      debeCambiarPassword: true,
    });
    expect(sesion.usuario.debeCambiarPassword).toBe(true);

    await cambiar(sesion.accessToken, PASSWORD_PRUEBAS, 'nuevaClave2026').expect(204);

    const usuario = await prueba.prisma.usuario.findUniqueOrThrow({
      where: { id: sesion.usuario.id },
    });
    expect(usuario.debeCambiarPassword).toBe(false);
    const res = await refrescar(sesion.refreshToken).expect(200);
    expect(res.body.usuario.debeCambiarPassword).toBe(false);
  });
});
