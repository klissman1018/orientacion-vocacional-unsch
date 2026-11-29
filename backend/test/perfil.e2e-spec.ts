import request from 'supertest';
import { type AppDePrueba, crearApp } from './utils/crear-app';
import { crearSegundaUniversidad, iniciarSesionComo } from './utils/fabricas';
import { limpiar } from './utils/limpiar';

const RUTA = '/api/v1/perfil';

/** Espera a que cambie el segundo: `usr:rev` revoca los tokens emitidos en segundos anteriores. */
const esperarOtroSegundo = () => new Promise((resolver) => setTimeout(resolver, 1100));

describe('Perfil (integración)', () => {
  let prueba: AppDePrueba;
  let carreraActiva: { id: string; nombre: string };
  let carreraInactiva: { id: string };

  beforeAll(async () => {
    prueba = await crearApp();
  });

  beforeEach(async () => {
    await limpiar(prueba.prisma, prueba.redis);
    const carreras = await prueba.prisma.carrera.findMany({
      where: { universidad: { slug: 'unsch' }, activa: true },
      orderBy: { nombre: 'asc' },
      take: 2,
    });
    carreraActiva = carreras[0];
    // Se desactiva una para la prueba y se restaura en afterEach.
    carreraInactiva = carreras[1];
    await prueba.prisma.carrera.update({
      where: { id: carreraInactiva.id },
      data: { activa: false },
    });
  });

  afterEach(async () => {
    await prueba.prisma.carrera.update({
      where: { id: carreraInactiva.id },
      data: { activa: true },
    });
  });

  afterAll(async () => {
    await prueba.cerrar();
  });

  const ver = (token: string) =>
    request(prueba.servidor).get(RUTA).set('Authorization', `Bearer ${token}`);
  const editar = (token: string, cuerpo: Record<string, unknown>) =>
    request(prueba.servidor).patch(RUTA).set('Authorization', `Bearer ${token}`).send(cuerpo);
  const cambiarRol = (token: string, cuerpo: Record<string, unknown>) =>
    request(prueba.servidor)
      .post(`${RUTA}/rol`)
      .set('Authorization', `Bearer ${token}`)
      .send(cuerpo);

  describe('lectura y guardado parcial', () => {
    it('GET /perfil como postulante → 200 con avance', async () => {
      const { accessToken } = await iniciarSesionComo(prueba.app, 'postulante', { anio: 2008 });
      const res = await ver(accessToken).expect(200);
      expect(res.body).toEqual({
        nombres: null,
        apellidos: null,
        anioNacimiento: 2008,
        colegioProcedencia: null,
        carrera: null,
        ciclo: null,
        preferencias: null,
        avance: {
          porcentaje: 0,
          faltantes: ['nombres', 'apellidos', 'colegioProcedencia', 'preferencias'],
        },
      });
      expect(res.headers['cache-control']).toBe('no-store');
    });

    it('PATCH { nombres } → 200 y se conserva en un segundo GET; el saludo de la sesión lo usa', async () => {
      const { accessToken } = await iniciarSesionComo(prueba.app, 'postulante');
      const res = await editar(accessToken, { nombres: '  Klissman  ' }).expect(200);
      expect(res.body.nombres).toBe('Klissman');
      expect(res.body.avance).toEqual({
        porcentaje: 25,
        faltantes: ['apellidos', 'colegioProcedencia', 'preferencias'],
      });

      const otraVez = await ver(accessToken).expect(200);
      expect(otraVez.body.nombres).toBe('Klissman');
      expect(otraVez.body.apellidos).toBeNull();

      const sesion = await request(prueba.servidor)
        .get('/api/v1/auth/sesion')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);
      expect(sesion.body).toMatchObject({ nombres: 'Klissman', perfil: { porcentaje: 25 } });
    });

    it('guardar una sección no toca las demás y nombres: null borra el campo', async () => {
      const { accessToken } = await iniciarSesionComo(prueba.app, 'postulante');
      await editar(accessToken, { nombres: 'Ana', apellidos: 'Quispe Huamán' }).expect(200);
      await editar(accessToken, { colegioProcedencia: 'IE Mariscal Cáceres' }).expect(200);
      await editar(accessToken, {
        preferencias: { modalidad: 'presencial', sede: 'huamanga', notificaciones: true },
      }).expect(200);

      const completo = await ver(accessToken).expect(200);
      expect(completo.body).toMatchObject({
        nombres: 'Ana',
        apellidos: 'Quispe Huamán',
        colegioProcedencia: 'IE Mariscal Cáceres',
        preferencias: { modalidad: 'presencial', sede: 'huamanga', notificaciones: true },
        avance: { porcentaje: 100, faltantes: [] },
      });

      const borrado = await editar(accessToken, { nombres: null }).expect(200);
      expect(borrado.body).toMatchObject({ nombres: null, apellidos: 'Quispe Huamán' });
      expect(borrado.body.avance.faltantes).toEqual(['nombres']);
    });

    it('un estudiante guarda su carrera y su ciclo, y GET los devuelve con el nombre', async () => {
      const { accessToken } = await iniciarSesionComo(prueba.app, 'estudiante');
      const res = await editar(accessToken, { carreraId: carreraActiva.id, ciclo: 3 }).expect(200);
      expect(res.body).toMatchObject({
        carrera: { id: carreraActiva.id, nombre: carreraActiva.nombre },
        ciclo: 3,
      });
    });
  });

  describe('validaciones por rol y valor', () => {
    it('PATCH { ciclo: 15 } → 422', async () => {
      const { accessToken } = await iniciarSesionComo(prueba.app, 'estudiante');
      const res = await editar(accessToken, { ciclo: 15 }).expect(422);
      expect(res.body.code).toBe('validacion');
      expect(res.body.errors).toEqual([
        expect.objectContaining({ campo: 'ciclo', mensaje: 'El ciclo va del 1 al 12.' }),
      ]);
    });

    it('un postulante envía carreraId → 422', async () => {
      const { accessToken } = await iniciarSesionComo(prueba.app, 'postulante');
      const res = await editar(accessToken, { carreraId: carreraActiva.id }).expect(422);
      expect(res.body.errors).toEqual([expect.objectContaining({ campo: 'carreraId' })]);
    });

    it('un estudiante envía colegioProcedencia → 422', async () => {
      const { accessToken } = await iniciarSesionComo(prueba.app, 'estudiante');
      const res = await editar(accessToken, { colegioProcedencia: 'IE 123' }).expect(422);
      expect(res.body.errors).toEqual([expect.objectContaining({ campo: 'colegioProcedencia' })]);
    });

    it('un estudiante con carreraId de otra universidad o inactiva → 422', async () => {
      const { accessToken } = await iniciarSesionComo(prueba.app, 'estudiante');
      const otra = await crearSegundaUniversidad(prueba.app);

      for (const carreraId of [otra.carreras[0].id, carreraInactiva.id]) {
        const res = await editar(accessToken, { carreraId }).expect(422);
        expect(res.body.errors).toEqual([
          expect.objectContaining({
            campo: 'carreraId',
            mensaje: 'Elige una carrera de la lista.',
          }),
        ]);
      }
    });

    it('nombres solo con espacios o con números → 422, sin guardar nada del cuerpo', async () => {
      const { accessToken } = await iniciarSesionComo(prueba.app, 'postulante');
      await editar(accessToken, { nombres: '   ' }).expect(422);
      const res = await editar(accessToken, { nombres: 'Ana2', apellidos: 'Quispe' }).expect(422);
      expect(res.body.errors).toEqual([
        expect.objectContaining({
          campo: 'nombres',
          mensaje: 'Escribe tu nombre solo con letras.',
        }),
      ]);
      expect((await ver(accessToken).expect(200)).body.apellidos).toBeNull();
    });

    it('anioNacimiento en el body → 422', async () => {
      const { accessToken } = await iniciarSesionComo(prueba.app, 'postulante');
      const res = await editar(accessToken, { anioNacimiento: 2000 }).expect(422);
      expect(res.body.errors).toEqual([expect.objectContaining({ campo: 'anioNacimiento' })]);
    });

    it('preferencias incompletas o con valores fuera de la lista → 422', async () => {
      const { accessToken } = await iniciarSesionComo(prueba.app, 'postulante');
      await editar(accessToken, { preferencias: { modalidad: 'presencial' } }).expect(422);
      await editar(accessToken, {
        preferencias: { modalidad: 'virtual', sede: 'huamanga', notificaciones: true },
      }).expect(422);
    });
  });

  describe('acceso', () => {
    it('un orientador o un administrador en GET /perfil → 403', async () => {
      for (const rol of ['orientador', 'administrador'] as const) {
        const { accessToken } = await iniciarSesionComo(prueba.app, rol);
        const res = await ver(accessToken).expect(403);
        expect(res.body.code).toBe('sin_permiso');
      }
    });

    it('sin token → 401', async () => {
      await request(prueba.servidor).get(RUTA).expect(401);
    });
  });

  describe('cambio de rol', () => {
    it('postulante → estudiante: token nuevo, el anterior deja de servir, se audita y se conserva el colegio', async () => {
      const sesion = await iniciarSesionComo(prueba.app, 'postulante');
      await editar(sesion.accessToken, { colegioProcedencia: 'IE Mariscal Cáceres' }).expect(200);
      await esperarOtroSegundo();

      const res = await cambiarRol(sesion.accessToken, {
        rol: 'estudiante',
        carreraId: carreraActiva.id,
        ciclo: 1,
      }).expect(200);
      expect(res.body).toMatchObject({
        accessToken: expect.any(String),
        usuario: { rol: 'estudiante', perfil: { porcentaje: expect.any(Number) } },
      });
      expect(res.headers['set-cookie']).toBeUndefined();

      // El token anterior (rol postulante) queda revocado; el nuevo funciona.
      await ver(sesion.accessToken).expect(401);
      const perfil = await ver(res.body.accessToken).expect(200);
      expect(perfil.body).toMatchObject({
        carrera: { id: carreraActiva.id },
        ciclo: 1,
        colegioProcedencia: 'IE Mariscal Cáceres',
      });

      const usuario = await prueba.prisma.usuario.findUniqueOrThrow({
        where: { id: sesion.usuario.id },
      });
      expect(usuario.rol).toBe('estudiante');
      const auditoria = await prueba.prisma.auditoria.findMany({ where: { accion: 'cambio_rol' } });
      expect(auditoria).toHaveLength(1);
      expect(auditoria[0].cambios).toEqual({ desde: 'postulante', hacia: 'estudiante' });

      // La misma familia sigue: el refresh da un token de estudiante.
      const renovado = await request(prueba.servidor)
        .post('/api/v1/auth/refresh')
        .set('Origin', 'http://localhost:5173')
        .set('Cookie', sesion.cookie)
        .expect(200);
      expect(renovado.body.usuario.rol).toBe('estudiante');
    });

    it('sin carrera ni ciclo también se puede pasar a estudiante', async () => {
      const { accessToken } = await iniciarSesionComo(prueba.app, 'postulante');
      const res = await cambiarRol(accessToken, { rol: 'estudiante' }).expect(200);
      expect(res.body.usuario.rol).toBe('estudiante');
    });

    it('con una carrera inactiva o un ciclo fuera de rango → 422 y el rol no cambia', async () => {
      const sesion = await iniciarSesionComo(prueba.app, 'postulante');
      await cambiarRol(sesion.accessToken, {
        rol: 'estudiante',
        carreraId: carreraInactiva.id,
      }).expect(422);
      await cambiarRol(sesion.accessToken, { rol: 'estudiante', ciclo: 0 }).expect(422);
      const usuario = await prueba.prisma.usuario.findUniqueOrThrow({
        where: { id: sesion.usuario.id },
      });
      expect(usuario.rol).toBe('postulante');
    });

    it('cualquier otra transición → 422 transicion_rol_no_permitida', async () => {
      const { accessToken } = await iniciarSesionComo(prueba.app, 'postulante');
      for (const rol of ['postulante', 'orientador', 'administrador']) {
        const res = await cambiarRol(accessToken, { rol }).expect(422);
        expect(res.body.code).toBe('transicion_rol_no_permitida');
      }
    });

    it('un estudiante no puede volver a postulante: la ruta es solo del postulante (403)', async () => {
      const { accessToken } = await iniciarSesionComo(prueba.app, 'estudiante');
      const res = await cambiarRol(accessToken, { rol: 'postulante' }).expect(403);
      expect(res.body.code).toBe('sin_permiso');
    });
  });
});
