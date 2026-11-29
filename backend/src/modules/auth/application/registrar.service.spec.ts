import { validarConfiguracion } from '../../../shared/config/configuracion';
import { ProblemaException } from '../../../shared/errores/problema.exception';
import type { PrismaService } from '../../../shared/prisma/prisma.service';
import { ejecutarConContexto } from '../../../shared/tenant/contexto-peticion';
import type { CatalogoFacade } from '../../catalogo';
import { anioActualLima } from '../domain/politica-edad';
import type { ConsentimientosRepository } from '../infrastructure/consentimientos.repository';
import type { UsuariosRepository } from '../infrastructure/usuarios.repository';
import type { AuditoriaService } from './auditoria.service';
import type { DocumentosLegalesService } from './documentos-legales.service';
import { type DatosRegistro, RegistrarService } from './registrar.service';
import type { SesionService } from './sesion.service';

const config = validarConfiguracion({
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  REDIS_URL: 'redis://localhost:6379',
  JWT_SECRET: 's'.repeat(40),
  BCRYPT_COST: '4',
});

const ANIO = anioActualLima();
const UNSCH = { id: 'u-unsch', slug: 'unsch', nombre: 'UNSCH' };
const VIGENTES = {
  terminos: { id: 'doc-t1', version: 1, titulo: 'T', contenido: '#', publicadoAt: '' },
  privacidad: { id: 'doc-p1', version: 1, titulo: 'P', contenido: '#', publicadoAt: '' },
};

const DATOS: DatosRegistro = {
  rol: 'postulante',
  email: '  Ana@Correo.COM ',
  password: 'clave1234',
  anioNacimiento: ANIO - 20,
  consentimientos: { terminosVersion: 1, privacidadVersion: 1 },
};

function crear() {
  const tx = { tx: true };
  const deps = {
    prisma: { $transaction: jest.fn((fn: (t: unknown) => unknown) => fn(tx)) },
    catalogo: { resolverUniversidad: jest.fn().mockResolvedValue(UNSCH) },
    documentos: { vigentes: jest.fn().mockResolvedValue(VIGENTES) },
    usuarios: {
      buscarPorEmail: jest.fn().mockResolvedValue(null),
      crearConPerfil: jest.fn().mockResolvedValue({ id: 'nuevo', rol: 'postulante' }),
    },
    consentimientos: { insertarVarios: jest.fn().mockResolvedValue(undefined) },
    auditoria: { registrar: jest.fn().mockResolvedValue(undefined) },
    sesiones: {
      abrirSesion: jest
        .fn()
        .mockResolvedValue({ sesion: { accessToken: 't' }, refreshToken: 'r', sid: 's' }),
    },
  };
  const servicio = new RegistrarService(
    deps.prisma as unknown as PrismaService,
    config,
    deps.catalogo as unknown as CatalogoFacade,
    deps.documentos as unknown as DocumentosLegalesService,
    deps.usuarios as unknown as UsuariosRepository,
    deps.consentimientos as unknown as ConsentimientosRepository,
    deps.auditoria as unknown as AuditoriaService,
    deps.sesiones as unknown as SesionService,
  );
  return { servicio, deps, tx };
}

async function codigoDe(promesa: Promise<unknown>): Promise<string> {
  try {
    await promesa;
  } catch (error) {
    if (error instanceof ProblemaException) return error.codigo;
    throw error;
  }
  throw new Error('No lanzó');
}

describe('RegistrarService', () => {
  it('adulto: normaliza el correo, crea todo en una transacción y abre la sesión', async () => {
    const { servicio, deps, tx } = crear();

    const resultado = await ejecutarConContexto({ ip: '::ffff:10.0.0.7' }, () =>
      servicio.registrar(DATOS, 'Mozilla'),
    );

    expect(deps.usuarios.buscarPorEmail).toHaveBeenCalledWith('ana@correo.com');
    expect(deps.usuarios.crearConPerfil).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({
        universidadId: 'u-unsch',
        email: 'ana@correo.com',
        rol: 'postulante',
        anioNacimiento: ANIO - 20,
        passwordHash: expect.stringMatching(/^\$2[aby]\$04\$/),
      }),
    );
    expect(deps.consentimientos.insertarVarios).toHaveBeenCalledWith(
      [
        expect.objectContaining({
          tipo: 'terminos',
          documentoId: 'doc-t1',
          versionDocumento: '1',
          ip: '10.0.0.7',
        }),
        expect.objectContaining({
          tipo: 'privacidad',
          documentoId: 'doc-p1',
          versionDocumento: '1',
        }),
      ],
      tx,
    );
    expect(deps.auditoria.registrar).toHaveBeenCalledWith(
      'registro',
      expect.objectContaining({
        usuarioId: 'nuevo',
        cambios: { rol: 'postulante', conTutor: false },
      }),
      tx,
    );
    expect(deps.sesiones.abrirSesion).toHaveBeenCalledWith('nuevo', 'Mozilla');
    expect(resultado.refreshToken).toBe('r');
  });

  it('16 años con tutor: añade el consentimiento del tutor con su correo normalizado', async () => {
    const { servicio, deps } = crear();
    await servicio.registrar({
      ...DATOS,
      anioNacimiento: ANIO - 16,
      declaracionTutor: true,
      emailTutor: ' Mama@Correo.com ',
    });
    const filas = deps.consentimientos.insertarVarios.mock.calls[0][0] as {
      tipo: string;
      emailTutor: string | null;
      documentoId: string | null;
    }[];
    expect(filas).toHaveLength(3);
    expect(filas[2]).toMatchObject({
      tipo: 'tutor',
      documentoId: null,
      emailTutor: 'mama@correo.com',
    });
  });

  it.each([
    ['rol administrador', { rol: 'administrador' }, 'rol_no_permitido'],
    ['13 años', { anioNacimiento: ANIO - 13, declaracionTutor: true }, 'menor_de_14'],
    ['más de 100 años', { anioNacimiento: ANIO - 101 }, 'validacion'],
    ['16 años sin tutor', { anioNacimiento: ANIO - 16 }, 'tutor_requerido'],
    [
      'correo del tutor igual al propio',
      { anioNacimiento: ANIO - 16, declaracionTutor: true, emailTutor: 'ANA@correo.com' },
      'validacion',
    ],
    [
      'versiones antiguas',
      { consentimientos: { terminosVersion: 2, privacidadVersion: 1 } },
      'version_desactualizada',
    ],
  ])('%s → %s y no escribe nada', async (_caso, cambios, codigo) => {
    const { servicio, deps } = crear();
    expect(await codigoDe(servicio.registrar({ ...DATOS, ...cambios } as DatosRegistro))).toBe(
      codigo,
    );
    expect(deps.prisma.$transaction).not.toHaveBeenCalled();
  });

  it('sin documentos vigentes → version_desactualizada', async () => {
    const { servicio, deps } = crear();
    deps.documentos.vigentes.mockResolvedValue({ terminos: VIGENTES.terminos });
    expect(await codigoDe(servicio.registrar(DATOS))).toBe('version_desactualizada');
  });

  it('sin universidad configurada → servicio_no_disponible', async () => {
    const { servicio, deps } = crear();
    deps.catalogo.resolverUniversidad.mockResolvedValue(null);
    expect(await codigoDe(servicio.registrar(DATOS))).toBe('servicio_no_disponible');
  });

  it.each([
    ['activa', 'correo_registrado'],
    ['suspendida', 'correo_registrado'],
    ['pendiente_eliminacion', 'eliminacion_en_curso'],
  ])('correo de una cuenta %s → %s', async (estado, codigo) => {
    const { servicio, deps } = crear();
    deps.usuarios.buscarPorEmail.mockResolvedValue({ id: 'x', estado });
    expect(await codigoDe(servicio.registrar(DATOS))).toBe(codigo);
    expect(deps.prisma.$transaction).not.toHaveBeenCalled();
  });
});
