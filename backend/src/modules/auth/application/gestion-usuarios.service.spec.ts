import { validarConfiguracion } from '../../../shared/config/configuracion';
import { ProblemaException } from '../../../shared/errores/problema.exception';
import type { PrismaService } from '../../../shared/prisma/prisma.service';
import type { RefreshTokensRepository } from '../infrastructure/refresh-tokens.repository';
import type { RevocacionStore } from '../infrastructure/revocacion.store';
import type { UsuariosRepository } from '../infrastructure/usuarios.repository';
import type { AuditoriaService } from './auditoria.service';
import { AuthFacade } from './auth.facade';
import { GestionUsuariosService } from './gestion-usuarios.service';

const config = validarConfiguracion({
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  REDIS_URL: 'redis://localhost:6379',
  JWT_SECRET: 's'.repeat(40),
  BCRYPT_COST: '4',
});

const ADMIN = {
  sub: '0192f6a0-0000-7000-8000-00000000000a',
  uid: 'unsch',
  rol: 'administrador',
  sid: 'f-admin',
  scope: 'app',
} as const;
const ID = '0192f6a0-0000-7000-8000-000000000001';

const objetivo = (cambios: Record<string, unknown> = {}) => ({
  id: ID,
  email: 'ana@correo.com',
  rol: 'orientador',
  estado: 'activa',
  createdAt: new Date('2026-11-01'),
  ultimoAcceso: null,
  perfil: { nombres: 'Ana', apellidos: 'Ríos' },
  ...cambios,
});

function crear() {
  const tx = { tx: true };
  const deps = {
    prisma: { $transaction: jest.fn((fn: (t: unknown) => unknown) => fn(tx)) },
    usuarios: {
      listarParaAdmin: jest.fn().mockResolvedValue({ items: [], total: 0 }),
      buscarPorEmail: jest.fn().mockResolvedValue(null),
      crearConPerfil: jest.fn().mockResolvedValue(objetivo()),
      bloquearAdministradoresActivos: jest.fn().mockResolvedValue([ADMIN.sub, 'otro']),
      buscarEnUniversidad: jest.fn().mockResolvedValue(objetivo()),
      actualizarEstado: jest.fn().mockResolvedValue(undefined),
      asignarPasswordTemporal: jest.fn().mockResolvedValue(undefined),
    },
    refreshTokens: { revocarTodasDelUsuario: jest.fn().mockResolvedValue(['f1', 'f2']) },
    revocacion: {
      revocarSesiones: jest.fn().mockResolvedValue(undefined),
      revocarUsuarioDesde: jest.fn().mockResolvedValue(undefined),
    },
    auditoria: { registrar: jest.fn().mockResolvedValue(undefined) },
  };
  const servicio = new GestionUsuariosService(
    deps.prisma as unknown as PrismaService,
    config,
    deps.usuarios as unknown as UsuariosRepository,
    deps.refreshTokens as unknown as RefreshTokensRepository,
    deps.revocacion as unknown as RevocacionStore,
    deps.auditoria as unknown as AuditoriaService,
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

describe('GestionUsuariosService', () => {
  it('listar: filtra por la universidad del administrador y devuelve la página', async () => {
    const { servicio, deps } = crear();
    expect(await servicio.listar(ADMIN, { q: 'ana' }, 2, 20)).toEqual({
      items: [],
      pagina: 2,
      tamano: 20,
      total: 0,
    });
    expect(deps.usuarios.listarParaAdmin).toHaveBeenCalledWith('unsch', { q: 'ana' }, 2, 20);
  });

  it('crearPersonal: correo normalizado, sin año, debe cambiar la contraseña y se audita sin datos personales', async () => {
    const { servicio, deps, tx } = crear();
    const creado = await servicio.crearPersonal(ADMIN, {
      rol: 'orientador',
      email: ' Ana@Correo.com ',
      nombres: 'Ana',
      apellidos: 'Ríos',
      passwordTemporal: 'Temporal2026',
    });
    expect(deps.usuarios.crearConPerfil).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({
        universidadId: 'unsch',
        email: 'ana@correo.com',
        rol: 'orientador',
        anioNacimiento: null,
        debeCambiarPassword: true,
        nombres: 'Ana',
      }),
    );
    expect(deps.auditoria.registrar).toHaveBeenCalledWith(
      'usuario_creado_por_admin',
      expect.objectContaining({
        usuarioId: ADMIN.sub,
        entidadId: ID,
        cambios: { rol: 'orientador' },
      }),
      tx,
    );
    expect(creado).toMatchObject({ id: ID, nombres: 'Ana', apellidos: 'Ríos', estado: 'activa' });
  });

  it('crearPersonal con un correo existente → 409', async () => {
    const { servicio, deps } = crear();
    deps.usuarios.buscarPorEmail.mockResolvedValue(objetivo());
    expect(
      await codigoDe(
        servicio.crearPersonal(ADMIN, {
          rol: 'administrador',
          email: 'ana@correo.com',
          nombres: 'Ana',
          apellidos: 'Ríos',
          passwordTemporal: 'Temporal2026',
        }),
      ),
    ).toBe('correo_registrado');
  });

  it('suspender: bloquea a los administradores, cambia el estado y revoca todas sus sesiones', async () => {
    const { servicio, deps, tx } = crear();
    const res = await servicio.suspender(ADMIN, ID);
    expect(deps.usuarios.bloquearAdministradoresActivos).toHaveBeenCalledWith(tx, 'unsch');
    expect(deps.usuarios.actualizarEstado).toHaveBeenCalledWith(tx, ID, 'suspendida');
    expect(deps.refreshTokens.revocarTodasDelUsuario).toHaveBeenCalledWith(
      ID,
      'suspension',
      undefined,
      tx,
    );
    expect(deps.revocacion.revocarSesiones).toHaveBeenCalledWith(['f1', 'f2']);
    expect(deps.revocacion.revocarUsuarioDesde).toHaveBeenCalledWith(ID);
    expect(res.estado).toBe('suspendida');
  });

  it('suspender: a sí mismo, al último administrador o a alguien ya suspendido → 409', async () => {
    const propio = crear();
    propio.deps.usuarios.buscarEnUniversidad.mockResolvedValue(
      objetivo({ id: ADMIN.sub, rol: 'administrador' }),
    );
    expect(await codigoDe(propio.servicio.suspender(ADMIN, ADMIN.sub))).toBe(
      'no_puede_suspenderse_a_si_mismo',
    );

    const ultimo = crear();
    ultimo.deps.usuarios.bloquearAdministradoresActivos.mockResolvedValue([ID]);
    ultimo.deps.usuarios.buscarEnUniversidad.mockResolvedValue(objetivo({ rol: 'administrador' }));
    expect(await codigoDe(ultimo.servicio.suspender(ADMIN, ID))).toBe('ultimo_administrador');

    const yaSuspendido = crear();
    yaSuspendido.deps.usuarios.buscarEnUniversidad.mockResolvedValue(
      objetivo({ estado: 'suspendida' }),
    );
    expect(await codigoDe(yaSuspendido.servicio.suspender(ADMIN, ID))).toBe(
      'transicion_estado_invalida',
    );
    expect(yaSuspendido.deps.revocacion.revocarSesiones).not.toHaveBeenCalled();
  });

  it('un id de otra universidad, anonimizado o que no es UUID → 404', async () => {
    const ajeno = crear();
    ajeno.deps.usuarios.buscarEnUniversidad.mockResolvedValue(null);
    expect(await codigoDe(ajeno.servicio.reactivar(ADMIN, ID))).toBe('no_encontrado');

    const anonimizado = crear();
    anonimizado.deps.usuarios.buscarEnUniversidad.mockResolvedValue(
      objetivo({ estado: 'anonimizada' }),
    );
    expect(await codigoDe(anonimizado.servicio.suspender(ADMIN, ID))).toBe('no_encontrado');

    const invalido = crear();
    expect(await codigoDe(invalido.servicio.suspender(ADMIN, 'x'))).toBe('no_encontrado');
    expect(invalido.deps.usuarios.buscarEnUniversidad).not.toHaveBeenCalled();
  });

  it('reactivar: solo desde suspendida', async () => {
    const { servicio, deps, tx } = crear();
    deps.usuarios.buscarEnUniversidad.mockResolvedValue(objetivo({ estado: 'suspendida' }));
    expect((await servicio.reactivar(ADMIN, ID)).estado).toBe('activa');
    expect(deps.usuarios.actualizarEstado).toHaveBeenCalledWith(tx, ID, 'activa');
    expect(deps.auditoria.registrar).toHaveBeenCalledWith(
      'cuenta_reactivada',
      expect.anything(),
      tx,
    );
  });

  it('asignarPasswordTemporal: obliga a cambiarla y revoca sus sesiones; sobre uno mismo → 409', async () => {
    const { servicio, deps, tx } = crear();
    await servicio.asignarPasswordTemporal(ADMIN, ID, 'Temporal2026');
    expect(deps.usuarios.asignarPasswordTemporal).toHaveBeenCalledWith(tx, ID, expect.any(String));
    expect(deps.refreshTokens.revocarTodasDelUsuario).toHaveBeenCalledWith(
      ID,
      'cambio_password',
      undefined,
      tx,
    );
    expect(deps.revocacion.revocarUsuarioDesde).toHaveBeenCalledWith(ID);
    expect(await codigoDe(servicio.asignarPasswordTemporal(ADMIN, ADMIN.sub, 'Temporal2026'))).toBe(
      'conflicto',
    );
  });
});

describe('AuthFacade', () => {
  it('delega cada operación en GestionUsuariosService', async () => {
    const gestion = {
      listar: jest.fn().mockResolvedValue('lista'),
      crearPersonal: jest.fn().mockResolvedValue('creado'),
      suspender: jest.fn().mockResolvedValue('suspendido'),
      reactivar: jest.fn().mockResolvedValue('reactivado'),
      asignarPasswordTemporal: jest.fn().mockResolvedValue(undefined),
    };
    const fachada = new AuthFacade(gestion as unknown as GestionUsuariosService);
    expect(await fachada.listarUsuarios(ADMIN, {}, 1, 20)).toBe('lista');
    expect(await fachada.crearPersonal(ADMIN, {} as never)).toBe('creado');
    expect(await fachada.suspender(ADMIN, ID)).toBe('suspendido');
    expect(await fachada.reactivar(ADMIN, ID)).toBe('reactivado');
    await fachada.asignarPasswordTemporal(ADMIN, ID, 'x');
    expect(gestion.asignarPasswordTemporal).toHaveBeenCalledWith(ADMIN, ID, 'x');
  });
});
