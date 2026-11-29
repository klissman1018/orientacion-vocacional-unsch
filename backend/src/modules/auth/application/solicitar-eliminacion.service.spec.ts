import bcrypt from 'bcrypt';
import type { Queue } from 'bullmq';
import { validarConfiguracion } from '../../../shared/config/configuracion';
import { ProblemaException } from '../../../shared/errores/problema.exception';
import type { PrismaService } from '../../../shared/prisma/prisma.service';
import type { RefreshTokensRepository } from '../infrastructure/refresh-tokens.repository';
import type { RevocacionStore } from '../infrastructure/revocacion.store';
import type { UsuariosRepository } from '../infrastructure/usuarios.repository';
import type { AuditoriaService } from './auditoria.service';
import { SolicitarEliminacionService } from './solicitar-eliminacion.service';

const config = validarConfiguracion({
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  REDIS_URL: 'redis://localhost:6379',
  JWT_SECRET: 's'.repeat(40),
  BCRYPT_COST: '4',
  GRACIA_ELIMINACION_DIAS: '7',
});

const DIA_MS = 24 * 60 * 60 * 1000;
const HASH = bcrypt.hashSync('clave1234', 4);
const ACTOR = {
  sub: 'u1',
  uid: 'unsch',
  rol: 'postulante',
  sid: 'f-actual',
  scope: 'app',
} as const;

function crear(usuario: Record<string, unknown> = {}, fila: Record<string, unknown> = {}) {
  const tx = { tx: true };
  const deps = {
    prisma: { $transaction: jest.fn((fn: (t: unknown) => unknown) => fn(tx)) },
    usuarios: {
      buscarPorId: jest.fn().mockResolvedValue({
        id: 'u1',
        universidadId: 'unsch',
        rol: 'postulante',
        estado: 'activa',
        passwordHash: HASH,
        ...usuario,
      }),
      bloquearAdministradoresActivos: jest.fn().mockResolvedValue(['u1']),
      bloquearPorId: jest.fn().mockResolvedValue({
        id: 'u1',
        universidadId: 'unsch',
        rol: 'postulante',
        estado: 'activa',
        ...fila,
      }),
      marcarPendienteEliminacion: jest.fn().mockResolvedValue(undefined),
    },
    refreshTokens: { revocarTodasDelUsuario: jest.fn().mockResolvedValue(['f-actual', 'f-otra']) },
    revocacion: {
      revocarSesiones: jest.fn().mockResolvedValue(undefined),
      revocarUsuarioDesde: jest.fn().mockResolvedValue(undefined),
    },
    auditoria: { registrar: jest.fn().mockResolvedValue(undefined) },
    cola: {
      remove: jest.fn().mockResolvedValue(0),
      add: jest.fn().mockResolvedValue({ id: 'anonimizar-u1' }),
    },
  };
  const servicio = new SolicitarEliminacionService(
    deps.prisma as unknown as PrismaService,
    config,
    deps.usuarios as unknown as UsuariosRepository,
    deps.refreshTokens as unknown as RefreshTokensRepository,
    deps.revocacion as unknown as RevocacionStore,
    deps.auditoria as unknown as AuditoriaService,
    deps.cola as unknown as Queue,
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

describe('SolicitarEliminacionService', () => {
  it('con la contraseña correcta: pendiente a 7 días, revoca todo y programa la anonimización', async () => {
    const { servicio, deps, tx } = crear();
    const antes = Date.now();
    const { fechaAnonimizacion } = await servicio.solicitar(ACTOR, 'clave1234');

    expect(Math.abs(fechaAnonimizacion.getTime() - (antes + 7 * DIA_MS))).toBeLessThan(2000);
    expect(deps.usuarios.marcarPendienteEliminacion).toHaveBeenCalledWith(
      tx,
      'u1',
      expect.any(Date),
      fechaAnonimizacion,
    );
    expect(deps.refreshTokens.revocarTodasDelUsuario).toHaveBeenCalledWith(
      'u1',
      'eliminacion',
      undefined,
      tx,
    );
    expect(deps.auditoria.registrar).toHaveBeenCalledWith(
      'eliminacion_solicitada',
      expect.objectContaining({ usuarioId: 'u1', universidadId: 'unsch' }),
      tx,
    );
    // Cada sesión una sola vez, incluida la actual.
    expect(deps.revocacion.revocarSesiones).toHaveBeenCalledWith(['f-actual', 'f-otra']);
    expect(deps.revocacion.revocarUsuarioDesde).toHaveBeenCalledWith('u1');

    expect(deps.cola.remove).toHaveBeenCalledWith('anonimizar-u1');
    const [nombre, datos, opciones] = deps.cola.add.mock.calls[0] as [
      string,
      unknown,
      { jobId: string; delay: number; attempts: number },
    ];
    expect(nombre).toBe('anonimizar-cuenta');
    expect(datos).toEqual({ usuarioId: 'u1' });
    expect(opciones.jobId).toBe('anonimizar-u1');
    expect(opciones.attempts).toBe(5);
    expect(Math.abs(opciones.delay - 7 * DIA_MS)).toBeLessThan(2000);
  });

  it('un estudiante no bloquea a los administradores', async () => {
    const { servicio, deps } = crear();
    await servicio.solicitar(ACTOR, 'clave1234');
    expect(deps.usuarios.bloquearAdministradoresActivos).not.toHaveBeenCalled();
  });

  it('con la contraseña incorrecta → password_actual_incorrecta, sin tocar nada', async () => {
    const { servicio, deps } = crear();
    expect(await codigoDe(servicio.solicitar(ACTOR, 'otra12345'))).toBe(
      'password_actual_incorrecta',
    );
    expect(deps.prisma.$transaction).not.toHaveBeenCalled();
    expect(deps.cola.add).not.toHaveBeenCalled();
  });

  it('una cuenta anonimizada o sin contraseña → sesion_invalida', async () => {
    expect(
      await codigoDe(crear({ estado: 'anonimizada' }).servicio.solicitar(ACTOR, 'clave1234')),
    ).toBe('sesion_invalida');
    expect(
      await codigoDe(crear({ passwordHash: null }).servicio.solicitar(ACTOR, 'clave1234')),
    ).toBe('sesion_invalida');
  });

  it('el último administrador activo → ultimo_administrador, con los administradores bloqueados', async () => {
    const { servicio, deps } = crear({ rol: 'administrador' }, { rol: 'administrador' });
    expect(
      await codigoDe(servicio.solicitar({ ...ACTOR, rol: 'administrador' }, 'clave1234')),
    ).toBe('ultimo_administrador');
    expect(deps.usuarios.bloquearAdministradoresActivos).toHaveBeenCalled();
    expect(deps.usuarios.marcarPendienteEliminacion).not.toHaveBeenCalled();
  });

  it('una fila que ya no está activa → transicion_estado_invalida', async () => {
    const { servicio, deps } = crear({}, { estado: 'pendiente_eliminacion' });
    expect(await codigoDe(servicio.solicitar(ACTOR, 'clave1234'))).toBe(
      'transicion_estado_invalida',
    );
    expect(deps.usuarios.marcarPendienteEliminacion).not.toHaveBeenCalled();
  });

  it('si la fila desapareció → sesion_invalida', async () => {
    const { servicio, deps } = crear();
    deps.usuarios.bloquearPorId.mockResolvedValue(null);
    expect(await codigoDe(servicio.solicitar(ACTOR, 'clave1234'))).toBe('sesion_invalida');
  });

  it('si Redis falla al encolar, la solicitud sigue siendo válida (la procesa el trabajo diario)', async () => {
    const { servicio, deps } = crear();
    deps.cola.add.mockRejectedValue(new Error('Redis caído'));
    await expect(servicio.solicitar(ACTOR, 'clave1234')).resolves.toHaveProperty(
      'fechaAnonimizacion',
    );
    expect(deps.usuarios.marcarPendienteEliminacion).toHaveBeenCalled();
  });
});
