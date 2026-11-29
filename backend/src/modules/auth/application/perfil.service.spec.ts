import type { PrismaService } from '../../../shared/prisma/prisma.service';
import { ProblemaException } from '../../../shared/errores/problema.exception';
import type { CatalogoFacade } from '../../catalogo';
import type { PerfilesRepository } from '../infrastructure/perfiles.repository';
import type { RevocacionStore } from '../infrastructure/revocacion.store';
import type { UsuariosRepository } from '../infrastructure/usuarios.repository';
import type { AuditoriaService } from './auditoria.service';
import { CambiarRolService } from './cambiar-rol.service';
import { PerfilService } from './perfil.service';
import type { SesionService } from './sesion.service';

const PERFIL = {
  usuarioId: 'u1',
  nombres: 'Ana',
  apellidos: null,
  anioNacimiento: 2008,
  colegioProcedencia: 'IE 1',
  carreraId: null,
  ciclo: null,
  preferencias: { modalidad: 'presencial', sede: 'huamanga', notificaciones: true },
  updatedAt: new Date(),
  carrera: null,
};

const actor = (rol: 'postulante' | 'estudiante') =>
  ({ sub: 'u1', uid: 'unsch', rol, sid: 'f1', scope: 'app' }) as const;

async function erroresDe(promesa: Promise<unknown>) {
  try {
    await promesa;
  } catch (error) {
    if (error instanceof ProblemaException) return { codigo: error.codigo, ...error.opciones };
    throw error;
  }
  throw new Error('No lanzó');
}

function crearPerfil(valida = true) {
  const perfiles = {
    obtener: jest.fn().mockResolvedValue(PERFIL),
    actualizarParcial: jest.fn().mockResolvedValue(PERFIL),
  };
  const catalogo = { validarCarrera: jest.fn().mockResolvedValue(valida) };
  const servicio = new PerfilService(
    perfiles as unknown as PerfilesRepository,
    catalogo as unknown as CatalogoFacade,
  );
  return { servicio, perfiles, catalogo };
}

describe('PerfilService', () => {
  it('obtener: arma la vista con preferencias y avance del rol', async () => {
    const { servicio } = crearPerfil();
    expect(await servicio.obtener(actor('postulante'))).toMatchObject({
      nombres: 'Ana',
      preferencias: { modalidad: 'presencial', sede: 'huamanga', notificaciones: true },
      avance: { porcentaje: 75, faltantes: ['apellidos'] },
    });
  });

  it('obtener sin perfil → 404', async () => {
    const { servicio, perfiles } = crearPerfil();
    perfiles.obtener.mockResolvedValue(null);
    expect((await erroresDe(servicio.obtener(actor('postulante')))).codigo).toBe('no_encontrado');
  });

  it('preferencias vacías o incompletas se leen como null', () => {
    const { servicio } = crearPerfil();
    for (const preferencias of [{}, { modalidad: 'presencial' }, [], null]) {
      expect(
        servicio.aVista('postulante', { ...PERFIL, preferencias } as never).preferencias,
      ).toBeNull();
    }
  });

  it('rechaza los campos del otro rol, todos en un solo 422', async () => {
    const { servicio, perfiles } = crearPerfil();
    const postulante = await erroresDe(
      servicio.actualizar(actor('postulante'), { carreraId: 'c1', ciclo: 2 }),
    );
    expect(postulante.codigo).toBe('validacion');
    expect(postulante.errors?.map((e) => e.campo)).toEqual(['carreraId', 'ciclo']);
    const estudiante = await erroresDe(
      servicio.actualizar(actor('estudiante'), { colegioProcedencia: 'IE 2' }),
    );
    expect(estudiante.errors?.map((e) => e.campo)).toEqual(['colegioProcedencia']);
    expect(perfiles.actualizarParcial).not.toHaveBeenCalled();
  });

  it('valida la carrera con el catálogo de su universidad; null la borra sin consultarlo', async () => {
    const { servicio, catalogo, perfiles } = crearPerfil(false);
    const error = await erroresDe(servicio.actualizar(actor('estudiante'), { carreraId: 'c9' }));
    expect(error.errors).toEqual([
      { campo: 'carreraId', mensaje: 'Elige una carrera de la lista.' },
    ]);
    expect(catalogo.validarCarrera).toHaveBeenCalledWith('unsch', 'c9');

    catalogo.validarCarrera.mockClear();
    await servicio.actualizar(actor('estudiante'), { carreraId: null });
    expect(catalogo.validarCarrera).not.toHaveBeenCalled();
    expect(perfiles.actualizarParcial).toHaveBeenCalledWith('u1', { carreraId: null });
  });
});

describe('CambiarRolService', () => {
  function crear(rolActual = 'postulante') {
    const tx = { tx: true };
    const deps = {
      prisma: { $transaction: jest.fn((fn: (t: unknown) => unknown) => fn(tx)) },
      usuarios: {
        buscarPorId: jest
          .fn()
          .mockResolvedValue({ id: 'u1', universidadId: 'unsch', rol: rolActual }),
        cambiarRol: jest.fn().mockResolvedValue(undefined),
      },
      perfiles: { actualizarParcial: jest.fn().mockResolvedValue(PERFIL) },
      perfil: { validar: jest.fn().mockResolvedValue(undefined) },
      revocacion: { revocarUsuarioDesde: jest.fn().mockResolvedValue(undefined) },
      auditoria: { registrar: jest.fn().mockResolvedValue(undefined) },
      sesiones: { emitir: jest.fn().mockResolvedValue({ accessToken: 'nuevo' }) },
    };
    const servicio = new CambiarRolService(
      deps.prisma as unknown as PrismaService,
      deps.usuarios as unknown as UsuariosRepository,
      deps.perfiles as unknown as PerfilesRepository,
      deps.perfil as unknown as PerfilService,
      deps.revocacion as unknown as RevocacionStore,
      deps.auditoria as unknown as AuditoriaService,
      deps.sesiones as unknown as SesionService,
    );
    return { servicio, deps, tx };
  }

  it('postulante → estudiante: cambia el rol y el perfil en una transacción, audita, revoca y reemite', async () => {
    const { servicio, deps, tx } = crear();
    const sesion = await servicio.cambiar(actor('postulante'), {
      rol: 'estudiante',
      carreraId: 'c1',
      ciclo: 1,
    });
    expect(deps.perfil.validar).toHaveBeenCalledWith('estudiante', 'unsch', {
      carreraId: 'c1',
      ciclo: 1,
    });
    expect(deps.usuarios.cambiarRol).toHaveBeenCalledWith(tx, 'u1', 'estudiante');
    expect(deps.perfiles.actualizarParcial).toHaveBeenCalledWith(
      'u1',
      { carreraId: 'c1', ciclo: 1 },
      tx,
    );
    expect(deps.auditoria.registrar).toHaveBeenCalledWith(
      'cambio_rol',
      expect.objectContaining({ cambios: { desde: 'postulante', hacia: 'estudiante' } }),
      tx,
    );
    expect(deps.revocacion.revocarUsuarioDesde).toHaveBeenCalledWith('u1');
    expect(deps.sesiones.emitir).toHaveBeenCalledWith('u1', 'f1', 'app');
    expect(sesion).toEqual({ accessToken: 'nuevo' });
  });

  it('sin carrera ni ciclo no toca el perfil', async () => {
    const { servicio, deps } = crear();
    await servicio.cambiar(actor('postulante'), { rol: 'estudiante' });
    expect(deps.perfiles.actualizarParcial).not.toHaveBeenCalled();
  });

  it('cualquier otra transición o un rol inventado → 422 transicion_rol_no_permitida', async () => {
    for (const [desde, hacia] of [
      ['postulante', 'administrador'],
      ['postulante', 'mentor'],
      ['estudiante', 'postulante'],
    ]) {
      const { servicio, deps } = crear(desde);
      expect((await erroresDe(servicio.cambiar(actor('postulante'), { rol: hacia }))).codigo).toBe(
        'transicion_rol_no_permitida',
      );
      expect(deps.prisma.$transaction).not.toHaveBeenCalled();
    }
  });

  it('sin usuario → 401', async () => {
    const { servicio, deps } = crear();
    deps.usuarios.buscarPorId.mockResolvedValue(null);
    expect(
      (await erroresDe(servicio.cambiar(actor('postulante'), { rol: 'estudiante' }))).codigo,
    ).toBe('sesion_invalida');
  });
});
