import request from 'supertest';
import { GestionUsuariosService } from '../src/modules/auth/application/gestion-usuarios.service';
import { type AppDePrueba, crearApp } from './utils/crear-app';
import {
  crearSegundaUniversidad,
  crearUsuario,
  iniciarSesionComo,
  PASSWORD_PRUEBAS,
  type SesionDePrueba,
} from './utils/fabricas';
import { limpiar } from './utils/limpiar';

const RUTA = '/api/v1/admin/usuarios';
const TEMPORAL = 'Temporal2026';

const comoTexto = (fila: unknown) =>
  JSON.stringify(fila, (_c, v: unknown) => (typeof v === 'bigint' ? v.toString() : v));

describe('Administración de usuarios (integración)', () => {
  let prueba: AppDePrueba;
  let admin: SesionDePrueba;

  beforeAll(async () => {
    prueba = await crearApp();
  });

  beforeEach(async () => {
    await limpiar(prueba.prisma, prueba.redis);
    admin = await iniciarSesionComo(prueba.app, 'administrador', { email: 'admin@unsch.test' });
  });

  afterAll(async () => {
    await prueba.cerrar();
  });

  const comoAdmin = (token = admin.accessToken) => ({
    listar: (consulta: Record<string, string | number> = {}) =>
      request(prueba.servidor).get(RUTA).query(consulta).set('Authorization', `Bearer ${token}`),
    crear: (cuerpo: Record<string, unknown>) =>
      request(prueba.servidor).post(RUTA).set('Authorization', `Bearer ${token}`).send(cuerpo),
    accion: (id: string, accion: string, cuerpo?: Record<string, unknown>) =>
      request(prueba.servidor)
        .post(`${RUTA}/${id}/${accion}`)
        .set('Authorization', `Bearer ${token}`)
        .send(cuerpo ?? {}),
  });

  const login = (email: string, password = PASSWORD_PRUEBAS) =>
    request(prueba.servidor).post('/api/v1/auth/login').send({ email, password });

  const verSesion = (token: string) =>
    request(prueba.servidor).get('/api/v1/auth/sesion').set('Authorization', `Bearer ${token}`);

  describe('listado y búsqueda', () => {
    it('páginas de 20 con total, ordenadas de la más nueva a la más antigua', async () => {
      for (let i = 0; i < 24; i += 1) {
        await crearUsuario(prueba.app, {
          email: `persona${String(i).padStart(2, '0')}@correo.com`,
        });
      }
      const primera = await comoAdmin().listar().expect(200);
      expect(primera.body).toMatchObject({ pagina: 1, tamano: 20, total: 25 });
      expect(primera.body.items).toHaveLength(20);
      expect(primera.body.items[0].email).toBe('persona23@correo.com');

      const segunda = await comoAdmin().listar({ pagina: 2 }).expect(200);
      expect(segunda.body.items).toHaveLength(5);
      const ids = new Set([...primera.body.items, ...segunda.body.items].map((u) => u.id));
      expect(ids.size).toBe(25);

      await comoAdmin().listar({ tamano: 51 }).expect(422);
    });

    it('q busca por correo y por nombre; rol y estado filtran; excluye las anonimizadas', async () => {
      const { usuario: rosa } = await crearUsuario(prueba.app, { email: 'rosa.quispe@correo.com' });
      const { usuario: juan } = await crearUsuario(prueba.app, {
        email: 'jperez@correo.com',
        rol: 'estudiante',
        estado: 'suspendida',
      });
      await prueba.prisma.perfil.update({
        where: { usuarioId: juan.id },
        data: { nombres: 'Juan Carlos', apellidos: 'Pérez Huamán' },
      });
      await crearUsuario(prueba.app, { email: 'oculta@correo.com', estado: 'anonimizada' });

      const porCorreo = await comoAdmin().listar({ q: 'rosa.q' }).expect(200);
      expect(porCorreo.body.items.map((u: { id: string }) => u.id)).toEqual([rosa.id]);

      const porNombre = await comoAdmin().listar({ q: 'pérez hua' }).expect(200);
      expect(porNombre.body.items.map((u: { id: string }) => u.id)).toEqual([juan.id]);
      expect(porNombre.body.items[0]).toMatchObject({
        nombres: 'Juan Carlos',
        apellidos: 'Pérez Huamán',
      });

      const estudiantes = await comoAdmin().listar({ rol: 'estudiante' }).expect(200);
      expect(estudiantes.body.items.map((u: { id: string }) => u.id)).toEqual([juan.id]);
      const suspendidas = await comoAdmin().listar({ estado: 'suspendida' }).expect(200);
      expect(suspendidas.body.total).toBe(1);

      const todos = await comoAdmin().listar().expect(200);
      expect(todos.body.items.some((u: { email: string }) => u.email === 'oculta@correo.com')).toBe(
        false,
      );
      await comoAdmin().listar({ estado: 'anonimizada' }).expect(422);
      await comoAdmin().listar({ q: 'a' }).expect(422);
    });

    it('la respuesta no expone preferencias, año de nacimiento, colegio ni consentimientos', async () => {
      const { usuario } = await crearUsuario(prueba.app, { email: 'dato@correo.com' });
      await prueba.prisma.perfil.update({
        where: { usuarioId: usuario.id },
        data: {
          colegioProcedencia: 'IE Secreta',
          preferencias: { modalidad: 'presencial', sede: 'huamanga', notificaciones: true },
        },
      });
      const res = await comoAdmin().listar({ q: 'dato@' }).expect(200);
      expect(Object.keys(res.body.items[0]).sort()).toEqual(
        [
          'apellidos',
          'createdAt',
          'email',
          'estado',
          'id',
          'nombres',
          'rol',
          'ultimoAcceso',
        ].sort(),
      );
      expect(JSON.stringify(res.body)).not.toMatch(/IE Secreta|presencial|2008|terminos/);
    });

    it('un usuario de otra universidad no aparece y sus acciones responden 404', async () => {
      const otra = await crearSegundaUniversidad(prueba.app);
      const { usuario: ajeno } = await crearUsuario(prueba.app, {
        email: 'ajeno@otra.edu',
        universidadId: otra.id,
      });
      const res = await comoAdmin().listar({ q: 'ajeno' }).expect(200);
      expect(res.body.total).toBe(0);

      for (const accion of ['suspender', 'reactivar']) {
        const r = await comoAdmin().accion(ajeno.id, accion).expect(404);
        expect(r.body.code).toBe('no_encontrado');
      }
      await comoAdmin()
        .accion(ajeno.id, 'password-temporal', { passwordTemporal: TEMPORAL })
        .expect(404);
      await comoAdmin().accion('no-es-un-uuid', 'suspender').expect(404);
    });
  });

  describe('creación de cuentas', () => {
    it('crea un orientador que debe cambiar su contraseña antes de usar la app', async () => {
      const res = await comoAdmin()
        .crear({
          rol: 'orientador',
          email: '  Orienta@UNSCH.edu.pe ',
          nombres: 'María',
          apellidos: 'Gálvez',
          passwordTemporal: TEMPORAL,
        })
        .expect(201);
      expect(res.body).toMatchObject({
        email: 'orienta@unsch.edu.pe',
        nombres: 'María',
        apellidos: 'Gálvez',
        rol: 'orientador',
        estado: 'activa',
        ultimoAcceso: null,
      });

      const creado = await prueba.prisma.usuario.findUniqueOrThrow({
        where: { id: res.body.id },
        include: { perfil: true },
      });
      expect(creado.debeCambiarPassword).toBe(true);
      expect(creado.perfil?.anioNacimiento).toBeNull();
      expect(creado.universidadId).toBe(admin.usuario.universidadId);

      const sesion = await login('orienta@unsch.edu.pe', TEMPORAL).expect(200);
      expect(sesion.body.usuario.debeCambiarPassword).toBe(true);
      const token = sesion.body.accessToken;
      const bloqueado = await request(prueba.servidor)
        .get('/api/v1/perfil')
        .set('Authorization', `Bearer ${token}`)
        .expect(403);
      expect(bloqueado.body.code).toBe('cambio_password_requerido');
      await request(prueba.servidor)
        .put('/api/v1/auth/password')
        .set('Authorization', `Bearer ${token}`)
        .send({ actual: TEMPORAL, nueva: 'MiClave2026' })
        .expect(204);
    });

    it('un correo repetido → 409 correo_registrado', async () => {
      await crearUsuario(prueba.app, { email: 'repetido@correo.com' });
      const res = await comoAdmin()
        .crear({
          rol: 'administrador',
          email: 'REPETIDO@correo.com',
          nombres: 'Ana',
          apellidos: 'Ríos',
          passwordTemporal: TEMPORAL,
        })
        .expect(409);
      expect(res.body.code).toBe('correo_registrado');
    });

    it('solo se crean orientadores o administradores, con una contraseña válida', async () => {
      const base = { email: 'x@correo.com', nombres: 'Ana', apellidos: 'Ríos' };
      await comoAdmin()
        .crear({ ...base, rol: 'postulante', passwordTemporal: TEMPORAL })
        .expect(422);
      await comoAdmin()
        .crear({ ...base, rol: 'orientador', passwordTemporal: 'solotexto' })
        .expect(422);
    });
  });

  describe('suspensión y reactivación', () => {
    it('suspender: su login responde 403 y su access token vigente 401 de inmediato; reactivar: vuelve a entrar', async () => {
      const victima = await iniciarSesionComo(prueba.app, 'postulante', {
        email: 'victima@correo.com',
      });
      await verSesion(victima.accessToken).expect(200);

      const suspendida = await comoAdmin().accion(victima.usuario.id, 'suspender').expect(200);
      expect(suspendida.body).toMatchObject({ id: victima.usuario.id, estado: 'suspendida' });
      await verSesion(victima.accessToken).expect(401);
      const intento = await login('victima@correo.com').expect(403);
      expect(intento.body.code).toBe('cuenta_suspendida');

      const otraVez = await comoAdmin().accion(victima.usuario.id, 'suspender').expect(409);
      expect(otraVez.body.code).toBe('transicion_estado_invalida');

      const reactivada = await comoAdmin().accion(victima.usuario.id, 'reactivar').expect(200);
      expect(reactivada.body.estado).toBe('activa');
      await login('victima@correo.com').expect(200);
      await comoAdmin().accion(victima.usuario.id, 'reactivar').expect(409);
    });

    it('suspenderse a sí mismo → 409 no_puede_suspenderse_a_si_mismo', async () => {
      const res = await comoAdmin().accion(admin.usuario.id, 'suspender').expect(409);
      expect(res.body.code).toBe('no_puede_suspenderse_a_si_mismo');
    });

    it('el último administrador activo no se suspende (409 ultimo_administrador)', async () => {
      const otro = await iniciarSesionComo(prueba.app, 'administrador', { email: 'b@unsch.test' });
      await comoAdmin().accion(otro.usuario.id, 'suspender').expect(200);

      // `otro` ya no es administrador activo, pero su petición pudo pasar la autenticación justo
      // antes de la suspensión: se simula llamando al servicio con su identidad.
      const servicio = prueba.app.get(GestionUsuariosService);
      await expect(
        servicio.suspender(
          {
            sub: otro.usuario.id,
            uid: otro.usuario.universidadId,
            rol: 'administrador',
            sid: otro.sid,
            scope: 'app',
          },
          admin.usuario.id,
        ),
      ).rejects.toMatchObject({ codigo: 'ultimo_administrador' });
      expect(
        await prueba.prisma.usuario.count({ where: { rol: 'administrador', estado: 'activa' } }),
      ).toBe(1);
    });

    it('dos administradores se suspenden entre sí a la vez: al final queda al menos uno activo', async () => {
      const otro = await iniciarSesionComo(prueba.app, 'administrador', { email: 'b@unsch.test' });
      const [r1, r2] = await Promise.all([
        comoAdmin().accion(otro.usuario.id, 'suspender'),
        comoAdmin(otro.accessToken).accion(admin.usuario.id, 'suspender'),
      ]);
      const estados = [r1.status, r2.status].sort();
      expect(estados).toContain(200);
      // El perdedor recibe 409 (último administrador) o 401 si ya lo habían suspendido.
      const perdedor = r1.status === 200 ? r2 : r1;
      expect([409, 401]).toContain(perdedor.status);
      if (perdedor.status === 409) expect(perdedor.body.code).toBe('ultimo_administrador');
      expect(
        await prueba.prisma.usuario.count({ where: { rol: 'administrador', estado: 'activa' } }),
      ).toBe(1);
    });
  });

  describe('contraseña temporal', () => {
    it('revoca sus sesiones y obliga a cambiarla', async () => {
      const victima = await iniciarSesionComo(prueba.app, 'estudiante', {
        email: 'olvido@correo.com',
      });
      await comoAdmin()
        .accion(victima.usuario.id, 'password-temporal', { passwordTemporal: TEMPORAL })
        .expect(204);

      await verSesion(victima.accessToken).expect(401);
      await request(prueba.servidor)
        .post('/api/v1/auth/refresh')
        .set('Origin', 'http://localhost:5173')
        .set('Cookie', victima.cookie)
        .expect(401);
      await login('olvido@correo.com').expect(401);

      const nueva = await login('olvido@correo.com', TEMPORAL).expect(200);
      expect(nueva.body.usuario.debeCambiarPassword).toBe(true);
      const perfil = await request(prueba.servidor)
        .get('/api/v1/perfil')
        .set('Authorization', `Bearer ${nueva.body.accessToken}`)
        .expect(403);
      expect(perfil.body.code).toBe('cambio_password_requerido');
    });

    it('no se asigna sobre uno mismo ni con una contraseña inválida', async () => {
      await comoAdmin()
        .accion(admin.usuario.id, 'password-temporal', { passwordTemporal: TEMPORAL })
        .expect(409);
      const { usuario } = await crearUsuario(prueba.app);
      await comoAdmin()
        .accion(usuario.id, 'password-temporal', { passwordTemporal: '1234' })
        .expect(422);
    });
  });

  describe('auditoría', () => {
    it('registra cada acción con el afectado, el administrador y sin correo ni nombres', async () => {
      const creado = await comoAdmin()
        .crear({
          rol: 'orientador',
          email: 'auditado@unsch.edu.pe',
          nombres: 'Rosa',
          apellidos: 'Cárdenas',
          passwordTemporal: TEMPORAL,
        })
        .expect(201);
      const id = creado.body.id as string;
      await comoAdmin().accion(id, 'suspender').expect(200);
      await comoAdmin().accion(id, 'reactivar').expect(200);
      await comoAdmin().accion(id, 'password-temporal', { passwordTemporal: TEMPORAL }).expect(204);

      const filas = await prueba.prisma.auditoria.findMany({
        where: { entidadId: id },
        orderBy: { id: 'asc' },
      });
      expect(filas.map((f) => f.accion)).toEqual([
        'usuario_creado_por_admin',
        'cuenta_suspendida',
        'cuenta_reactivada',
        'password_temporal_asignada',
      ]);
      for (const fila of filas) {
        expect(fila.usuarioId).toBe(admin.usuario.id);
        expect(fila.universidadId).toBe(admin.usuario.universidadId);
        const cambios = comoTexto(fila.cambios);
        expect(cambios).not.toMatch(/@|Rosa|Cárdenas|Temporal2026/);
      }
    });
  });
});
