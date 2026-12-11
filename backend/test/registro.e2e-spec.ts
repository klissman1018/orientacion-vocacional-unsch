import request from 'supertest';
import { anioActualLima } from '../src/modules/auth/domain/politica-edad';
import { type AppDePrueba, crearApp } from './utils/crear-app';
import { limpiar } from './utils/limpiar';

const RUTA = '/api/v1/auth/registro';

// Años relativos al actual (en Lima) para que las pruebas no caduquen: con 2026, son 2008, 2010
// y 2013, los del quickstart.
const ANIO = anioActualLima();
const ANIO_ADULTO = ANIO - 18;
const ANIO_16 = ANIO - 16;
const ANIO_13 = ANIO - 13;

interface CuerpoRegistro {
  rol?: string;
  email?: string;
  password?: string;
  anioNacimiento?: number;
  consentimientos?: { terminosVersion: number; privacidadVersion: number };
  declaracionTutor?: boolean;
  emailTutor?: string;
  [extra: string]: unknown;
}

let contador = 0;
function registro(cambios: CuerpoRegistro = {}): CuerpoRegistro {
  contador += 1;
  return {
    rol: 'postulante',
    email: `ana${contador}@correo.com`,
    password: 'clave1234',
    anioNacimiento: ANIO_ADULTO,
    consentimientos: { terminosVersion: 1, privacidadVersion: 1 },
    ...cambios,
  };
}

describe('POST /auth/registro (integración)', () => {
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

  const enviar = (cuerpo: CuerpoRegistro) => request(prueba.servidor).post(RUTA).send(cuerpo);

  describe('casos de éxito', () => {
    it('adulto → 201 con SesionDto, cookie rt y 2 consentimientos con versión y fecha', async () => {
      const cuerpo = registro({ email: '  Ana.Quispe@Correo.COM ' });
      const res = await enviar(cuerpo).expect(201);

      expect(res.body).toMatchObject({
        accessToken: expect.any(String),
        expiraEn: 900,
        usuario: {
          email: 'ana.quispe@correo.com',
          rol: 'postulante',
          universidad: { slug: 'unsch' },
          nombres: null,
          debeCambiarPassword: false,
          documentosPendientes: [],
          perfil: { porcentaje: 0 },
          eliminacion: null,
        },
      });

      const cookie = ([] as string[]).concat(res.headers['set-cookie'] ?? []).join(';');
      expect(cookie).toMatch(/rt=[A-Za-z0-9_-]{43}/);
      expect(cookie).toMatch(/HttpOnly/i);
      expect(cookie).toMatch(/SameSite=Strict/i);
      expect(cookie).toMatch(/Path=\/api\/v1\/auth/);

      const consentimientos = await prueba.prisma.consentimiento.findMany({
        where: { usuarioId: res.body.usuario.id },
        orderBy: { tipo: 'asc' },
      });
      expect(consentimientos.map((c) => [c.tipo, c.versionDocumento])).toEqual([
        ['terminos', '1'],
        ['privacidad', '1'],
      ]);
      for (const c of consentimientos) {
        expect(c.aceptadoAt).toBeInstanceOf(Date);
        expect(c.documentoId).not.toBeNull();
        expect(c.ip).not.toBeNull();
      }
    });

    it('16 años con tutor y emailTutor → 3 consentimientos', async () => {
      const res = await enviar(
        registro({
          anioNacimiento: ANIO_16,
          declaracionTutor: true,
          emailTutor: 'Mama@Correo.com',
        }),
      ).expect(201);

      const tutor = await prueba.prisma.consentimiento.findMany({
        where: { usuarioId: res.body.usuario.id },
      });
      expect(tutor).toHaveLength(3);
      const filaTutor = tutor.find((c) => c.tipo === 'tutor');
      expect(filaTutor).toMatchObject({
        documentoId: null,
        versionDocumento: '1',
        emailTutor: 'mama@correo.com',
      });
    });

    it('guarda el año de nacimiento en el perfil y el usuario queda en la UNSCH', async () => {
      const res = await enviar(registro({ rol: 'estudiante' })).expect(201);
      const usuario = await prueba.prisma.usuario.findUniqueOrThrow({
        where: { id: res.body.usuario.id },
        include: { universidad: true, perfil: true },
      });
      expect(usuario.universidad.slug).toBe('unsch');
      expect(usuario.rol).toBe('estudiante');
      expect(usuario.passwordHash).toMatch(/^\$2[aby]\$/);
      expect(usuario.perfil?.anioNacimiento).toBe(ANIO_ADULTO);
    });

    it('auditoría registra `registro` sin el correo', async () => {
      const cuerpo = registro();
      const res = await enviar(cuerpo).expect(201);
      const filas = await prueba.prisma.auditoria.findMany({ where: { accion: 'registro' } });
      expect(filas).toHaveLength(1);
      expect(filas[0].usuarioId).toBe(res.body.usuario.id);
      const fila = JSON.stringify(filas[0], (_clave, valor: unknown) =>
        typeof valor === 'bigint' ? valor.toString() : valor,
      );
      expect(fila).not.toContain(cuerpo.email);
      expect(fila).not.toContain('@');
    });
  });

  describe('rechazos', () => {
    it('16 años sin tutor → 422 tutor_requerido y nada guardado', async () => {
      const res = await enviar(registro({ anioNacimiento: ANIO_16 })).expect(422);
      expect(res.body.code).toBe('tutor_requerido');
      expect(await prueba.prisma.usuario.count()).toBe(0);
    });

    it('13 años → 422 menor_de_14 y 0 filas en usuarios', async () => {
      const res = await enviar(
        registro({ anioNacimiento: ANIO_13, declaracionTutor: true }),
      ).expect(422);
      expect(res.body.code).toBe('menor_de_14');
      expect(await prueba.prisma.usuario.count()).toBe(0);
      expect(await prueba.prisma.consentimiento.count()).toBe(0);
      expect(await prueba.prisma.auditoria.count()).toBe(0);
    });

    it('el mismo correo con mayúsculas y espacios → 409 correo_registrado', async () => {
      await enviar(registro({ email: 'luis@correo.com' })).expect(201);
      const res = await enviar(registro({ email: '  LUIS@Correo.com  ' })).expect(409);
      expect(res.body.code).toBe('correo_registrado');
    });

    it('un correo con eliminación en curso → 409 eliminacion_en_curso', async () => {
      const creado = await enviar(registro({ email: 'rosa@correo.com' })).expect(201);
      await prueba.prisma.usuario.update({
        where: { id: creado.body.usuario.id },
        data: { estado: 'pendiente_eliminacion' },
      });
      const res = await enviar(registro({ email: 'rosa@correo.com' })).expect(409);
      expect(res.body.code).toBe('eliminacion_en_curso');
    });

    it('rol administrador → 422 rol_no_permitido', async () => {
      const res = await enviar(registro({ rol: 'administrador' })).expect(422);
      expect(res.body.code).toBe('rol_no_permitido');
      expect(await prueba.prisma.usuario.count()).toBe(0);
    });

    it('un campo extra `dni` → 422 validacion', async () => {
      const res = await enviar(registro({ dni: '12345678' })).expect(422);
      expect(res.body.code).toBe('validacion');
      expect(res.body.errors).toContainEqual({
        campo: 'dni',
        mensaje: 'Este campo no está permitido.',
      });
    });

    it('versiones antiguas o inexistentes → 409 version_desactualizada', async () => {
      const res = await enviar(
        registro({ consentimientos: { terminosVersion: 2, privacidadVersion: 1 } }),
      ).expect(409);
      expect(res.body.code).toBe('version_desactualizada');
    });

    it('contraseña `solotexto` → 422 validacion en password', async () => {
      const res = await enviar(registro({ password: 'solotexto' })).expect(422);
      expect(res.body.code).toBe('validacion');
      expect(res.body.errors.map((e: { campo: string }) => e.campo)).toContain('password');
    });

    it('un correo de tutor igual al propio → 422 validacion en emailTutor', async () => {
      const res = await enviar(
        registro({
          email: 'teo@correo.com',
          anioNacimiento: ANIO_16,
          declaracionTutor: true,
          emailTutor: 'TEO@correo.com',
        }),
      ).expect(422);
      expect(res.body.errors.map((e: { campo: string }) => e.campo)).toContain('emailTutor');
    });

    it('sin consentimientos → 422 validacion', async () => {
      const { consentimientos: _omitido, ...sinConsentimientos } = registro();
      const res = await enviar(sinConsentimientos).expect(422);
      expect(res.body.code).toBe('validacion');
    });
  });

  describe('concurrencia y límites', () => {
    it('dos peticiones simultáneas con el mismo correo → una 201 y una 409', async () => {
      const cuerpo = registro({ email: 'mismo@correo.com' });
      const respuestas = await Promise.all([enviar(cuerpo), enviar(cuerpo)]);
      expect(respuestas.map((r) => r.status).sort()).toEqual([201, 409]);
      expect(respuestas.find((r) => r.status === 409)?.body.code).toBe('correo_registrado');
      expect(await prueba.prisma.usuario.count({ where: { email: 'mismo@correo.com' } })).toBe(1);
    });

    it('con LIMITE_REGISTRO_IP_MIN por defecto, la petición 60 pasa y la 61 → 429 (F02, R-12)', async () => {
      // Peticiones inválidas (rápidas, sin bcrypt): el límite cuenta todas las peticiones. La 60
      // todavía llega a la validación (422); la 61 la frena el limitador.
      for (let i = 0; i < 60; i++) {
        await enviar({ rol: 'postulante' }).expect(422);
      }
      const res = await enviar(registro()).expect(429);
      expect(res.body.code).toBe('demasiadas_peticiones');
      expect(res.headers['retry-after']).toBeDefined();
    });
  });
});
