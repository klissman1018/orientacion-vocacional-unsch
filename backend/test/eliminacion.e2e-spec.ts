import { getQueueToken } from '@nestjs/bullmq';
import type { Queue } from 'bullmq';
import request from 'supertest';
import { anioActualLima } from '../src/modules/auth/domain/politica-edad';
import { NOMBRE_COOKIE_REFRESH } from '../src/shared/auth/cookie-refresh';
import { COLAS, jobIdAnonimizacion } from '../src/shared/colas/colas.module';
import { type AppDePrueba, crearApp } from './utils/crear-app';
import { iniciarSesionComo, PASSWORD_PRUEBAS, type SesionDePrueba } from './utils/fabricas';
import { limpiar } from './utils/limpiar';

const RUTA_SOLICITAR = '/api/v1/cuenta/eliminacion';
const RUTA_CANCELAR = '/api/v1/cuenta/eliminacion/cancelar';
const DIA_MS = 24 * 60 * 60 * 1000;
/** Margen para comparar fechas calculadas en el servidor. */
const MARGEN_MS = 10_000;

const claimsDe = (token: string) =>
  JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()) as {
    scope: string;
    sid: string;
  };

/** Las cookies `Set-Cookie` de la respuesta, siempre como lista. */
const cookiesDe = (res: request.Response): string[] => {
  const valor = res.headers['set-cookie'] as string | string[] | undefined;
  if (!valor) return [];
  return Array.isArray(valor) ? valor : [valor];
};

describe('Eliminación de la cuenta (integración)', () => {
  let prueba: AppDePrueba;
  let cola: Queue;

  beforeAll(async () => {
    prueba = await crearApp();
    cola = prueba.app.get<Queue>(getQueueToken(COLAS.cuentas));
  });

  beforeEach(async () => {
    await limpiar(prueba.prisma, prueba.redis);
  });

  afterAll(async () => {
    await prueba.cerrar();
  });

  const solicitar = (accessToken: string, password: string) =>
    request(prueba.servidor)
      .post(RUTA_SOLICITAR)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ password });

  const login = (email: string, password = PASSWORD_PRUEBAS) =>
    request(prueba.servidor).post('/api/v1/auth/login').send({ email, password });

  const cancelar = (accessToken: string) =>
    request(prueba.servidor).post(RUTA_CANCELAR).set('Authorization', `Bearer ${accessToken}`);

  const verSesion = (accessToken: string) =>
    request(prueba.servidor)
      .get('/api/v1/auth/sesion')
      .set('Authorization', `Bearer ${accessToken}`);

  /** Postulante con el perfil lleno, para comprobar que la cancelación no pierde datos. */
  async function postulanteConPerfil(): Promise<SesionDePrueba> {
    const sesion = await iniciarSesionComo(prueba.app, 'postulante');
    await prueba.prisma.perfil.update({
      where: { usuarioId: sesion.usuario.id },
      data: {
        nombres: 'Ana',
        apellidos: 'Quispe',
        colegioProcedencia: 'IE Mariscal Cáceres',
        preferencias: { modalidad: 'presencial', sede: 'ayacucho', notificaciones: true },
      },
    });
    return sesion;
  }

  describe('solicitud', () => {
    it('con la contraseña incorrecta → 422 password_actual_incorrecta y la cuenta sigue activa', async () => {
      const sesion = await iniciarSesionComo(prueba.app, 'postulante');
      const res = await solicitar(sesion.accessToken, 'noesesta1').expect(422);
      expect(res.body.code).toBe('password_actual_incorrecta');

      const usuario = await prueba.prisma.usuario.findUniqueOrThrow({
        where: { id: sesion.usuario.id },
      });
      expect(usuario.estado).toBe('activa');
      await verSesion(sesion.accessToken).expect(200);
    });

    it('sin contraseña → 422 validacion', async () => {
      const sesion = await iniciarSesionComo(prueba.app, 'postulante');
      const res = await request(prueba.servidor)
        .post(RUTA_SOLICITAR)
        .set('Authorization', `Bearer ${sesion.accessToken}`)
        .send({})
        .expect(422);
      expect(res.body.code).toBe('validacion');
    });

    it('con la correcta → 202 con la fecha a 7 días, sesiones revocadas, cookie borrada y trabajo retrasado', async () => {
      const sesion = await iniciarSesionComo(prueba.app, 'estudiante');
      const antes = Date.now();
      const res = await solicitar(sesion.accessToken, PASSWORD_PRUEBAS).expect(202);

      const fecha = new Date(res.body.fechaAnonimizacion as string).getTime();
      expect(Math.abs(fecha - (antes + 7 * DIA_MS))).toBeLessThan(MARGEN_MS);

      // La cookie del refresh se borra.
      expect(cookiesDe(res).some((c) => c.startsWith(`${NOMBRE_COOKIE_REFRESH}=;`))).toBe(true);

      const usuario = await prueba.prisma.usuario.findUniqueOrThrow({
        where: { id: sesion.usuario.id },
      });
      expect(usuario.estado).toBe('pendiente_eliminacion');
      expect(usuario.eliminacionSolicitadaAt).not.toBeNull();
      expect(usuario.anonimizarDesde?.getTime()).toBe(fecha);

      // Todas las sesiones quedan revocadas: el token anterior y el refresh ya no sirven.
      await verSesion(sesion.accessToken).expect(401);
      await request(prueba.servidor)
        .post('/api/v1/auth/refresh')
        .set('Origin', 'http://localhost:5173')
        .set('Cookie', sesion.cookie)
        .expect(401);
      const tokens = await prueba.prisma.refreshToken.findMany({
        where: { usuarioId: sesion.usuario.id },
      });
      expect(tokens.length).toBeGreaterThan(0);
      expect(tokens.every((t) => t.revocadoMotivo === 'eliminacion')).toBe(true);

      // El trabajo retrasado que anonimiza la cuenta al vencer el plazo.
      const trabajo = await cola.getJob(jobIdAnonimizacion(sesion.usuario.id));
      expect(trabajo).toBeDefined();
      expect(trabajo!.name).toBe('anonimizar-cuenta');
      expect(trabajo!.data).toEqual({ usuarioId: sesion.usuario.id });
      expect(await trabajo!.isDelayed()).toBe(true);
      expect(Math.abs(trabajo!.opts.delay! - 7 * DIA_MS)).toBeLessThan(MARGEN_MS);
      expect(trabajo!.opts.attempts).toBe(5);
    });

    it('el último administrador activo → 409 ultimo_administrador', async () => {
      const admin = await iniciarSesionComo(prueba.app, 'administrador');
      const res = await solicitar(admin.accessToken, PASSWORD_PRUEBAS).expect(409);
      expect(res.body.code).toBe('ultimo_administrador');

      const usuario = await prueba.prisma.usuario.findUniqueOrThrow({
        where: { id: admin.usuario.id },
      });
      expect(usuario.estado).toBe('activa');
    });

    it('un administrador que no es el último sí puede eliminar su cuenta', async () => {
      await iniciarSesionComo(prueba.app, 'administrador');
      const otro = await iniciarSesionComo(prueba.app, 'administrador');
      await solicitar(otro.accessToken, PASSWORD_PRUEBAS).expect(202);
    });

    it('sin sesión → 401', async () => {
      await request(prueba.servidor)
        .post(RUTA_SOLICITAR)
        .send({ password: PASSWORD_PRUEBAS })
        .expect(401);
    });
  });

  describe('inicio de sesión durante el plazo', () => {
    it('el login → 200 con scope cancelar_eliminacion, la fecha y sin cookie', async () => {
      const sesion = await iniciarSesionComo(prueba.app, 'postulante');
      const solicitud = await solicitar(sesion.accessToken, PASSWORD_PRUEBAS).expect(202);

      const res = await login(sesion.usuario.email!).expect(200);
      expect(claimsDe(res.body.accessToken as string).scope).toBe('cancelar_eliminacion');
      expect(res.body.usuario.eliminacion).toEqual({
        fechaAnonimizacion: solicitud.body.fechaAnonimizacion,
      });
      expect(cookiesDe(res).filter((c) => c.startsWith(`${NOMBRE_COOKIE_REFRESH}=`))).toEqual([]);

      // No crea una familia de refresh tokens nueva.
      const vigentes = await prueba.prisma.refreshToken.count({
        where: { usuarioId: sesion.usuario.id, revocadoAt: null },
      });
      expect(vigentes).toBe(0);
    });

    it('ese token solo sirve para la sesión, cancelar y salir: GET /perfil → 403', async () => {
      const sesion = await iniciarSesionComo(prueba.app, 'postulante');
      await solicitar(sesion.accessToken, PASSWORD_PRUEBAS).expect(202);
      const { accessToken } = (await login(sesion.usuario.email!).expect(200)).body as {
        accessToken: string;
      };

      const perfil = await request(prueba.servidor)
        .get('/api/v1/perfil')
        .set('Authorization', `Bearer ${accessToken}`);
      expect([401, 403]).toContain(perfil.status);

      const sesionActual = await verSesion(accessToken).expect(200);
      expect(sesionActual.body.eliminacion).not.toBeNull();

      await request(prueba.servidor)
        .post('/api/v1/auth/logout')
        .set('Origin', 'http://localhost:5173')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(204);
      await verSesion(accessToken).expect(401);
    });

    it('la contraseña incorrecta sigue respondiendo 401 credenciales_invalidas', async () => {
      const sesion = await iniciarSesionComo(prueba.app, 'postulante');
      await solicitar(sesion.accessToken, PASSWORD_PRUEBAS).expect(202);
      const res = await login(sesion.usuario.email!, 'noesesta1').expect(401);
      expect(res.body.code).toBe('credenciales_invalidas');
    });

    it('un registro con el mismo correo → 409 eliminacion_en_curso', async () => {
      const sesion = await iniciarSesionComo(prueba.app, 'postulante');
      await solicitar(sesion.accessToken, PASSWORD_PRUEBAS).expect(202);

      const res = await request(prueba.servidor)
        .post('/api/v1/auth/registro')
        .send({
          rol: 'postulante',
          email: sesion.usuario.email,
          password: 'otraClave2026',
          anioNacimiento: anioActualLima() - 20,
          consentimientos: { terminosVersion: 1, privacidadVersion: 1 },
        })
        .expect(409);
      expect(res.body.code).toBe('eliminacion_en_curso');
    });
  });

  describe('cancelación', () => {
    it('→ 200 con una sesión normal; la cuenta vuelve a activa, intacta y sin el trabajo retrasado', async () => {
      const sesion = await postulanteConPerfil();
      const perfilAntes = await prueba.prisma.perfil.findUniqueOrThrow({
        where: { usuarioId: sesion.usuario.id },
      });
      await solicitar(sesion.accessToken, PASSWORD_PRUEBAS).expect(202);
      expect(await cola.getJob(jobIdAnonimizacion(sesion.usuario.id))).toBeDefined();

      const restringido = (await login(sesion.usuario.email!).expect(200)).body as {
        accessToken: string;
      };
      const res = await cancelar(restringido.accessToken).expect(200);

      // Sesión normal: scope app, cookie de refresh y sin eliminación pendiente.
      expect(claimsDe(res.body.accessToken as string).scope).toBe('app');
      expect(res.body.usuario.eliminacion).toBeNull();
      const cookie = cookiesDe(res).find((c) => c.startsWith(`${NOMBRE_COOKIE_REFRESH}=`));
      expect(cookie).toBeDefined();
      expect(cookie).not.toMatch(new RegExp(`^${NOMBRE_COOKIE_REFRESH}=;`));

      // El token nuevo sirve para el uso normal y el refresh funciona.
      await request(prueba.servidor)
        .get('/api/v1/perfil')
        .set('Authorization', `Bearer ${res.body.accessToken as string}`)
        .expect(200);
      await request(prueba.servidor)
        .post('/api/v1/auth/refresh')
        .set('Origin', 'http://localhost:5173')
        .set('Cookie', cookie!.split(';')[0])
        .expect(200);
      // El token restringido ya no sirve.
      await verSesion(restringido.accessToken).expect(401);

      const usuario = await prueba.prisma.usuario.findUniqueOrThrow({
        where: { id: sesion.usuario.id },
        include: { perfil: true },
      });
      expect(usuario).toMatchObject({
        estado: 'activa',
        email: sesion.usuario.email,
        eliminacionSolicitadaAt: null,
        anonimizarDesde: null,
        anonimizadaAt: null,
        deletedAt: null,
      });
      expect(usuario.passwordHash).toBe(sesion.usuario.passwordHash);
      expect(usuario.perfil).toEqual({ ...perfilAntes, updatedAt: expect.any(Date) });

      expect(await cola.getJob(jobIdAnonimizacion(sesion.usuario.id))).toBeUndefined();
    });

    it('con una cuenta que no está pendiente → 409 eliminacion_no_pendiente', async () => {
      const sesion = await iniciarSesionComo(prueba.app, 'postulante');
      const res = await cancelar(sesion.accessToken).expect(409);
      expect(res.body.code).toBe('eliminacion_no_pendiente');
    });

    it('se puede volver a solicitar después de cancelar', async () => {
      const sesion = await iniciarSesionComo(prueba.app, 'postulante');
      await solicitar(sesion.accessToken, PASSWORD_PRUEBAS).expect(202);
      const restringido = (await login(sesion.usuario.email!).expect(200)).body.accessToken;
      const normal = (await cancelar(restringido as string).expect(200)).body.accessToken;

      await solicitar(normal as string, PASSWORD_PRUEBAS).expect(202);
      const trabajo = await cola.getJob(jobIdAnonimizacion(sesion.usuario.id));
      expect(trabajo).toBeDefined();
      expect(await trabajo!.isDelayed()).toBe(true);
    });
  });

  describe('auditoría', () => {
    it('registra eliminacion_solicitada y eliminacion_cancelada del titular, sin datos personales', async () => {
      const sesion = await iniciarSesionComo(prueba.app, 'postulante');
      await solicitar(sesion.accessToken, PASSWORD_PRUEBAS).expect(202);
      const restringido = (await login(sesion.usuario.email!).expect(200)).body.accessToken;
      await cancelar(restringido as string).expect(200);

      const filas = await prueba.prisma.auditoria.findMany({
        where: { accion: { in: ['eliminacion_solicitada', 'eliminacion_cancelada'] } },
        orderBy: { id: 'asc' },
      });
      expect(filas.map((f) => f.accion)).toEqual([
        'eliminacion_solicitada',
        'eliminacion_cancelada',
      ]);
      for (const fila of filas) {
        expect(fila.usuarioId).toBe(sesion.usuario.id);
        expect(fila.universidadId).toBe(sesion.usuario.universidadId);
        expect(JSON.stringify(fila.cambios)).not.toContain(sesion.usuario.email!);
      }
    });
  });
});
