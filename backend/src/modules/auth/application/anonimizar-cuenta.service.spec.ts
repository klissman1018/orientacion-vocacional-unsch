import type { PrismaService } from '../../../shared/prisma/prisma.service';
import type { RefreshTokensRepository } from '../infrastructure/refresh-tokens.repository';
import { AnonimizarCuentaService } from './anonimizar-cuenta.service';
import type { AuditoriaService } from './auditoria.service';

const DIA_MS = 24 * 60 * 60 * 1000;

/** Cada `$queryRaw` devuelve la siguiente cuenta de la lista (y después, ninguna). */
function crear(cuentas: { id: string; universidadId: string }[]) {
  const pendientes = [...cuentas];
  const tx = {
    $queryRaw: jest.fn(() => Promise.resolve(pendientes.length ? [pendientes.shift()] : [])),
    usuario: { update: jest.fn().mockResolvedValue(undefined) },
    perfil: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    consentimiento: { updateMany: jest.fn().mockResolvedValue({ count: 2 }) },
    refreshToken: { deleteMany: jest.fn().mockResolvedValue({ count: 1 }) },
    resultadoTest: { deleteMany: jest.fn().mockResolvedValue({ count: 1 }) },
    auditoria: { updateMany: jest.fn().mockResolvedValue({ count: 3 }) },
  };
  const deps = {
    prisma: { $transaction: jest.fn((fn: (t: unknown) => unknown) => fn(tx)) },
    auditoria: { registrar: jest.fn().mockResolvedValue(undefined) },
    refreshTokens: { borrarVencidos: jest.fn().mockResolvedValue(4) },
  };
  const servicio = new AnonimizarCuentaService(
    deps.prisma as unknown as PrismaService,
    deps.auditoria as unknown as AuditoriaService,
    deps.refreshTokens as unknown as RefreshTokensRepository,
  );
  return { servicio, deps, tx };
}

const cuenta = (id: string) => ({ id, universidadId: 'unsch' });

describe('AnonimizarCuentaService', () => {
  it('procesa todas las cuentas vencidas, en lotes, cada una en su transacción', async () => {
    const { servicio, deps } = crear([cuenta('a'), cuenta('b'), cuenta('c')]);
    expect(await servicio.anonimizarVencidas(2)).toBe(3);
    // 3 cuentas + 1 consulta vacía que cierra el último lote.
    expect(deps.prisma.$transaction).toHaveBeenCalledTimes(4);
    expect(deps.auditoria.registrar).toHaveBeenCalledTimes(3);
  });

  it('aplica el plan de anonimización a usuario, perfil, consentimientos, tokens y auditoría', async () => {
    const { servicio, deps, tx } = crear([cuenta('a')]);
    await servicio.anonimizarVencidas();

    expect(tx.usuario.update).toHaveBeenCalledWith({
      where: { id: 'a' },
      data: expect.objectContaining({ email: null, passwordHash: null, estado: 'anonimizada' }),
    });
    expect(tx.perfil.updateMany).toHaveBeenCalledWith({
      where: { usuarioId: 'a' },
      data: expect.objectContaining({ nombres: null, preferencias: {} }),
    });
    expect(tx.consentimiento.updateMany).toHaveBeenCalledWith({
      where: { usuarioId: 'a' },
      data: { ip: null, emailTutor: null },
    });
    expect(tx.refreshToken.deleteMany).toHaveBeenCalledWith({ where: { usuarioId: 'a' } });
    expect(tx.resultadoTest.deleteMany).toHaveBeenCalledWith({ where: { usuarioId: 'a' } });
    expect(tx.auditoria.updateMany).toHaveBeenCalledWith({
      where: { usuarioId: 'a' },
      data: { ip: null },
    });
    expect(deps.auditoria.registrar).toHaveBeenCalledWith(
      'cuenta_anonimizada',
      { usuarioId: 'a', universidadId: 'unsch' },
      tx,
    );
  });

  it('sin cuentas vencidas no hace nada', async () => {
    const { servicio, tx } = crear([]);
    expect(await servicio.anonimizarVencidas()).toBe(0);
    expect(tx.usuario.update).not.toHaveBeenCalled();
  });

  it('anonimizarSiVencida solo actúa si la consulta con bloqueo devuelve la cuenta', async () => {
    const vencida = crear([cuenta('a')]);
    expect(await vencida.servicio.anonimizarSiVencida('a')).toBe(true);
    expect(vencida.tx.usuario.update).toHaveBeenCalled();

    const noVencida = crear([]);
    expect(await noVencida.servicio.anonimizarSiVencida('a')).toBe(false);
    expect(noVencida.tx.usuario.update).not.toHaveBeenCalled();
  });

  it('limpiarTokensVencidos borra los vencidos hace más de 1 día', async () => {
    const { servicio, deps } = crear([]);
    const ahora = new Date('2026-11-29T12:00:00Z');
    expect(await servicio.limpiarTokensVencidos(ahora)).toBe(4);
    expect(deps.refreshTokens.borrarVencidos).toHaveBeenCalledWith(
      new Date(ahora.getTime() - DIA_MS),
    );
  });

  it('un error dentro de la transacción se propaga (BullMQ reintenta)', async () => {
    const { servicio, tx } = crear([cuenta('a')]);
    tx.perfil.updateMany.mockRejectedValue(new Error('falló'));
    await expect(servicio.anonimizarVencidas()).rejects.toThrow('falló');
  });
});
