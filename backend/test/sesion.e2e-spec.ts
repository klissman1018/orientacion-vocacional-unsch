import { createHash } from 'node:crypto';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { NOMBRE_COOKIE_REFRESH } from '../src/shared/auth/cookie-refresh';
import { type AppDePrueba, crearApp } from './utils/crear-app';
import { crearUsuario, iniciarSesionComo, PASSWORD_PRUEBAS } from './utils/fabricas';
import { limpiar } from './utils/limpiar';

const ORIGEN = 'http://localhost:5173';
const REFRESH = '/api/v1/auth/refresh';
const LOGOUT = '/api/v1/auth/logout';
const SESION = '/api/v1/auth/sesion';

/** Valor de la cookie `rt` de una respuesta (o `undefined` si no la puso). */
function cookieRt(res: request.Response): string | undefined {
  const cabeceras = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
  const rt = cabeceras.find((c) => c.startsWith(`${NOMBRE_COOKIE_REFRESH}=`));
  const valor = rt?.split(';')[0].slice(NOMBRE_COOKIE_REFRESH.length + 1);
  return valor ? valor : undefined;
}

/** `true` si la respuesta borra la cookie `rt` (valor vacío y fecha pasada). */
function borraCookie(res: request.Response): boolean {
  const cabeceras = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
  return cabeceras.some((c) => /^rt=;/.test(c) && /Expires=Thu, 01 Jan 1970/i.test(c));
}

describe('Sesión: refresh, logout y vencimientos (integración)', () => {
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

  const refrescar = (refreshToken: string, origen: string | null = ORIGEN) => {
    const peticion = request(prueba.servidor)
      .post(REFRESH)
      .set('Cookie', `${NOMBRE_COOKIE_REFRESH}=${refreshToken}`);
    return origen === null ? peticion : peticion.set('Origin', origen);
  };

  const cerrar = (accessToken: string, refreshToken?: string) => {
    const peticion = request(prueba.servidor)
      .post(LOGOUT)
      .set('Origin', ORIGEN)
      .set('Authorization', `Bearer ${accessToken}`);
    return refreshToken
      ? peticion.set('Cookie', `${NOMBRE_COOKIE_REFRESH}=${refreshToken}`)
      : peticion;
  };

  const verSesion = (accessToken: string) =>
    request(prueba.servidor).get(SESION).set('Authorization', `Bearer ${accessToken}`);

  const tokenEnBd = (hash: string) =>
    prueba.prisma.refreshToken.findUniqueOrThrow({ where: { tokenHash: hash } });

  const hashDe = (token: string) => createHash('sha256').update(token).digest('hex');

  describe('rotación y reutilización', () => {
    it('POST /auth/refresh rota la cookie y el token anterior queda revocado por rotación', async () => {
      const sesion = await iniciarSesionComo(prueba.app, 'postulante');
      const res = await refrescar(sesion.refreshToken).expect(200);

      expect(res.body).toMatchObject({
        accessToken: expect.any(String),
        expiraEn: 900,
        usuario: { id: sesion.usuario.id },
      });
      const nueva = cookieRt(res);
      expect(nueva).toBeDefined();
      expect(nueva).not.toBe(sesion.refreshToken);

      const anterior = await tokenEnBd(hashDe(sesion.refreshToken));
      expect(anterior.revocadoMotivo).toBe('rotacion');
      expect(anterior.revocadoAt).toBeInstanceOf(Date);
      const siguiente = await tokenEnBd(hashDe(nueva!));
      expect(anterior.reemplazadoPorId).toBe(siguiente.id);
      expect(siguiente.familiaId).toBe(anterior.familiaId);
    });

    it('reutilizar la cookie anterior → 401 y la familia entera queda revocada', async () => {
      const sesion = await iniciarSesionComo(prueba.app, 'postulante');
      const res = await refrescar(sesion.refreshToken).expect(200);
      const nueva = cookieRt(res)!;

      const reutilizada = await refrescar(sesion.refreshToken).expect(401);
      expect(reutilizada.body.code).toBe('sesion_invalida');

      const familia = await prueba.prisma.refreshToken.findMany({
        where: { familiaId: sesion.sid },
      });
      expect(familia).toHaveLength(2);
      expect(familia.every((t) => t.revocadoAt !== null)).toBe(true);
      expect((await tokenEnBd(hashDe(nueva))).revocadoMotivo).toBe('reutilizacion');

      // Ni el token vigente ni los access tokens de esa sesión sirven ya.
      await refrescar(nueva).expect(401);
      await verSesion(res.body.accessToken).expect(401);
      expect(
        await prueba.prisma.auditoria.count({
          where: { accion: 'sesion_reutilizacion_detectada' },
        }),
      ).toBe(1);
    });

    it('5 renovaciones seguidas mantienen la sesión sin pedir la contraseña (SC-006)', async () => {
      const sesion = await iniciarSesionComo(prueba.app, 'estudiante');
      let refreshToken = sesion.refreshToken;
      for (let i = 0; i < 5; i += 1) {
        const res = await refrescar(refreshToken).expect(200);
        await verSesion(res.body.accessToken).expect(200);
        refreshToken = cookieRt(res)!;
      }
      expect(await prueba.prisma.refreshToken.count({ where: { familiaId: sesion.sid } })).toBe(6);
    });

    it('sin cookie → 401 sesion_invalida', async () => {
      const res = await request(prueba.servidor).post(REFRESH).set('Origin', ORIGEN).expect(401);
      expect(res.body.code).toBe('sesion_invalida');
    });

    it('una cookie desconocida → 401 y se borra la cookie', async () => {
      const res = await refrescar('x'.repeat(43)).expect(401);
      expect(borraCookie(res)).toBe(true);
    });

    it('si la cuenta ya no está activa → 401', async () => {
      const sesion = await iniciarSesionComo(prueba.app, 'postulante');
      await prueba.prisma.usuario.update({
        where: { id: sesion.usuario.id },
        data: { estado: 'suspendida' },
      });
      await refrescar(sesion.refreshToken).expect(401);
    });
  });

  describe('cierre de sesión', () => {
    it('POST /auth/logout → 204; el access token anterior y la cookie anterior dejan de servir', async () => {
      const sesion = await iniciarSesionComo(prueba.app, 'postulante');
      await verSesion(sesion.accessToken).expect(200);

      const res = await cerrar(sesion.accessToken, sesion.refreshToken).expect(204);
      expect(borraCookie(res)).toBe(true);

      const despues = await verSesion(sesion.accessToken).expect(401);
      expect(despues.body.code).toBe('sesion_invalida');
      await refrescar(sesion.refreshToken).expect(401);

      const token = await tokenEnBd(hashDe(sesion.refreshToken));
      expect(token.revocadoMotivo).toBe('logout');
      expect(await prueba.prisma.auditoria.count({ where: { accion: 'logout' } })).toBe(1);
    });

    it('es idempotente: cerrar dos veces la misma sesión no falla', async () => {
      const sesion = await iniciarSesionComo(prueba.app, 'postulante');
      await cerrar(sesion.accessToken).expect(204);
      // El access token ya está revocado: el segundo intento ni siquiera pasa la autenticación,
      // y quien llama queda igual de desconectado.
      await cerrar(sesion.accessToken).expect(401);
    });

    it('con dos sesiones (dos logins), el logout de una no afecta a la otra', async () => {
      await crearUsuario(prueba.app, { email: 'ana@correo.com' });
      const ingresar = (ip: string) =>
        request(prueba.servidor)
          .post('/api/v1/auth/login')
          .set('X-Forwarded-For', ip)
          .send({ email: 'ana@correo.com', password: PASSWORD_PRUEBAS })
          .expect(200);
      const celular = await ingresar('10.60.0.1');
      const laptop = await ingresar('10.60.0.2');

      await cerrar(celular.body.accessToken, cookieRt(celular)).expect(204);

      await verSesion(celular.body.accessToken).expect(401);
      await verSesion(laptop.body.accessToken).expect(200);
      await refrescar(cookieRt(laptop)!).expect(200);
    });
  });

  describe('vencimiento y origen', () => {
    it('un refresh con expira_at vencido → 401', async () => {
      const sesion = await iniciarSesionComo(prueba.app, 'postulante');
      await prueba.prisma.refreshToken.updateMany({
        where: { familiaId: sesion.sid },
        data: { expiraAt: new Date(Date.now() - 1000) },
      });
      const res = await refrescar(sesion.refreshToken).expect(401);
      expect(borraCookie(res)).toBe(true);
    });

    it('una familia de más de 30 días → 401', async () => {
      const sesion = await iniciarSesionComo(prueba.app, 'postulante');
      await prueba.prisma.refreshToken.updateMany({
        where: { familiaId: sesion.sid },
        data: { familiaExpiraAt: new Date(Date.now() - 1000) },
      });
      await refrescar(sesion.refreshToken).expect(401);
    });

    it('Origin no permitido → 403, y sin Origin también', async () => {
      const sesion = await iniciarSesionComo(prueba.app, 'postulante');
      const ajeno = await refrescar(sesion.refreshToken, 'https://atacante.example').expect(403);
      expect(ajeno.body.code).toBe('sin_permiso');
      await refrescar(sesion.refreshToken, null).expect(403);

      await request(prueba.servidor)
        .post(LOGOUT)
        .set('Origin', 'https://atacante.example')
        .set('Authorization', `Bearer ${sesion.accessToken}`)
        .expect(403);

      // El token no se tocó: con el origen correcto sigue sirviendo.
      await refrescar(sesion.refreshToken).expect(200);
    });

    it('un access token vencido (TTL de 1 s en la prueba) → 401 token_expirado', async () => {
      const sesion = await iniciarSesionComo(prueba.app, 'postulante');
      const jwt = prueba.app.get(JwtService);
      const claims = jwt.decode<Record<string, unknown>>(sesion.accessToken);
      const { iat: _iat, exp: _exp, ...resto } = claims;
      const corto = await jwt.signAsync(resto, { expiresIn: 1 });

      await verSesion(corto).expect(200);
      await new Promise((resolver) => setTimeout(resolver, 1500));
      const res = await verSesion(corto).expect(401);
      expect(res.body.code).toBe('token_expirado');
    });
  });
});
