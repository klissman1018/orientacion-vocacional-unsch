import type { Queue } from 'bullmq';
import { ProblemaException } from '../../../shared/errores/problema.exception';
import type { PrismaService } from '../../../shared/prisma/prisma.service';
import type { RevocacionStore } from '../infrastructure/revocacion.store';
import type { UsuariosRepository } from '../infrastructure/usuarios.repository';
import type { AuditoriaService } from './auditoria.service';
import { CancelarEliminacionService } from './cancelar-eliminacion.service';
import type { SesionService } from './sesion.service';

const ACTOR = {
  sub: 'u1',
  uid: 'unsch',
  rol: 'postulante',
  sid: 'restringida',
  scope: 'cancelar_eliminacion',
} as const;

function crear(estado = 'pendiente_eliminacion') {
  const tx = { tx: true };
  const deps = {
    prisma: { $transaction: jest.fn((fn: (t: unknown) => unknown) => fn(tx)) },
    usuarios: {
      bloquearPorId: jest.fn().mockResolvedValue({ id: 'u1', universidadId: 'unsch', estado }),
      cancelarEliminacion: jest.fn().mockResolvedValue(undefined),
    },
    revocacion: { revocarSesion: jest.fn().mockResolvedValue(undefined) },
    auditoria: { registrar: jest.fn().mockResolvedValue(undefined) },
    sesiones: {
      abrirSesion: jest.fn().mockResolvedValue({ sesion: { accessToken: 't' }, refreshToken: 'r' }),
    },
    cola: { remove: jest.fn().mockResolvedValue(1) },
  };
  const servicio = new CancelarEliminacionService(
    deps.prisma as unknown as PrismaService,
    deps.usuarios as unknown as UsuariosRepository,
    deps.revocacion as unknown as RevocacionStore,
    deps.auditoria as unknown as AuditoriaService,
    deps.sesiones as unknown as SesionService,
    deps.cola as unknown as Queue,
  );
  return { servicio, deps, tx };
}

describe('CancelarEliminacionService', () => {
  it('vuelve a activa, audita, quita el trabajo, revoca el token restringido y abre una sesión', async () => {
    const { servicio, deps, tx } = crear();
    const resultado = await servicio.cancelar(ACTOR, 'ua');

    expect(deps.usuarios.cancelarEliminacion).toHaveBeenCalledWith(tx, 'u1');
    expect(deps.auditoria.registrar).toHaveBeenCalledWith(
      'eliminacion_cancelada',
      { usuarioId: 'u1', universidadId: 'unsch' },
      tx,
    );
    expect(deps.cola.remove).toHaveBeenCalledWith('anonimizar-u1');
    expect(deps.revocacion.revocarSesion).toHaveBeenCalledWith('restringida');
    expect(deps.sesiones.abrirSesion).toHaveBeenCalledWith('u1', 'ua');
    expect(resultado.refreshToken).toBe('r');
  });

  it.each(['activa', 'anonimizada', 'suspendida'])(
    'una cuenta %s → eliminacion_no_pendiente, sin abrir sesión',
    async (estado) => {
      const { servicio, deps } = crear(estado);
      const error = await servicio.cancelar(ACTOR).catch((e: unknown) => e);
      expect(error).toBeInstanceOf(ProblemaException);
      expect((error as ProblemaException).codigo).toBe('eliminacion_no_pendiente');
      expect(deps.usuarios.cancelarEliminacion).not.toHaveBeenCalled();
      expect(deps.sesiones.abrirSesion).not.toHaveBeenCalled();
    },
  );

  it('si no se puede quitar el trabajo, la cancelación sigue (el trabajo no hará nada)', async () => {
    const { servicio, deps } = crear();
    deps.cola.remove.mockRejectedValue(new Error('Redis caído'));
    await expect(servicio.cancelar(ACTOR)).resolves.toHaveProperty('refreshToken', 'r');
  });
});
