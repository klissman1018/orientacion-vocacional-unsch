import type { AuditoriaService } from '../../auth';
import type { CatalogoFacade } from '../../catalogo';
import type { UsuarioActualDto } from '../../../shared/auth/tipos';
import type { PrismaService } from '../../../shared/prisma/prisma.service';
import { CUESTIONARIO_VIGENTE } from '../domain/cuestionario-riasec-v1';
import type { ResultadosTestRepository } from '../infrastructure/resultados-test.repository';
import { TestVocacionalService } from './test-vocacional.service';

const USUARIO: UsuarioActualDto = {
  sub: 'usr-1',
  uid: 'uni-1',
  rol: 'postulante',
  sid: 'fam-1',
  scope: 'app',
};

const BIOLOGIA = {
  id: 'car-bio',
  nombre: 'Biología',
  pesos: { R: 0.7, I: 0.95, A: 0.3, S: 0.3, E: 0.2, C: 0.4 },
};

/** I = 5, R = 4, C = 3, resto = 1. */
const RESPUESTAS = CUESTIONARIO_VIGENTE.items.map(
  (i) => ({ R: 4, I: 5, A: 1, S: 1, E: 1, C: 3 })[i.dimension],
);

function crear() {
  const tx = { tx: true };
  const deps = {
    prisma: { $transaction: jest.fn((fn: (t: unknown) => unknown) => fn(tx)) },
    resultados: {
      reemplazar: jest.fn().mockResolvedValue(undefined),
      buscar: jest.fn().mockResolvedValue(null),
    },
    catalogo: { perfilesRiasec: jest.fn().mockResolvedValue([BIOLOGIA]) },
    auditoria: { registrar: jest.fn().mockResolvedValue(undefined) },
  };
  const servicio = new TestVocacionalService(
    deps.prisma as unknown as PrismaService,
    deps.resultados as unknown as ResultadosTestRepository,
    deps.catalogo as unknown as CatalogoFacade,
    deps.auditoria as unknown as AuditoriaService,
  );
  return { servicio, deps, tx };
}

describe('TestVocacionalService', () => {
  it('el cuestionario público no revela la dimensión de los ítems', () => {
    const { servicio } = crear();
    const cuestionario = servicio.cuestionario();
    expect(cuestionario.version).toBe('riasec-v1');
    expect(cuestionario.items).toHaveLength(42);
    expect(cuestionario.items[0]).toEqual({ id: 1, texto: expect.any(String) });
    expect(JSON.stringify(cuestionario)).not.toContain('dimension');
  });

  it('responder calcula, reemplaza el resultado y audita sin puntajes en una transacción', async () => {
    const { servicio, deps, tx } = crear();
    const vista = await servicio.responder(USUARIO, {
      version: 'riasec-v1',
      respuestas: RESPUESTAS,
    });

    expect(vista).toMatchObject({
      version: 'riasec-v1',
      codigo: 'IRC',
      empates: [],
      pocoDiferenciado: false,
      puntajes: { R: 75, I: 100, A: 0, S: 0, E: 0, C: 50 },
      carreras: [{ id: 'car-bio', nombre: 'Biología', codigo: 'IRC' }],
    });
    expect(deps.resultados.reemplazar).toHaveBeenCalledWith(
      expect.objectContaining({
        usuarioId: 'usr-1',
        universidadId: 'uni-1',
        codigo: 'IRC',
        respuestas: RESPUESTAS,
      }),
      tx,
    );
    const [accion, datos, cliente] = deps.auditoria.registrar.mock.calls[0];
    expect(accion).toBe('test_completado');
    expect(cliente).toBe(tx);
    expect(JSON.stringify(datos)).not.toMatch(/IRC|puntajes|respuestas/);
    expect(deps.catalogo.perfilesRiasec).toHaveBeenCalledWith('uni-1');
  });

  it('otra versión del cuestionario → version_cuestionario_desactualizada', async () => {
    const { servicio, deps } = crear();
    await expect(
      servicio.responder(USUARIO, { version: 'riasec-v0', respuestas: RESPUESTAS }),
    ).rejects.toMatchObject({ codigo: 'version_cuestionario_desactualizada' });
    expect(deps.resultados.reemplazar).not.toHaveBeenCalled();
  });

  it('respuestas inválidas → validacion', async () => {
    const { servicio, deps } = crear();
    await expect(
      servicio.responder(USUARIO, { version: 'riasec-v1', respuestas: [1, 2, 3] }),
    ).rejects.toMatchObject({ codigo: 'validacion' });
    expect(deps.prisma.$transaction).not.toHaveBeenCalled();
  });

  it('resultado sin guardar → sin_resultado', async () => {
    const { servicio } = crear();
    await expect(servicio.resultado(USUARIO)).rejects.toMatchObject({ codigo: 'sin_resultado' });
  });

  it('resultado guardado: conserva el código y recalcula las carreras con el mapeo actual', async () => {
    const { servicio, deps } = crear();
    deps.resultados.buscar.mockResolvedValue({
      versionCuestionario: 'riasec-v1',
      puntajes: { R: 75, I: 100, A: 0, S: 0, E: 0, C: 50 },
      codigo: 'IRC',
      completadoAt: new Date('2026-12-13T10:00:00Z'),
    });
    expect(await servicio.resultado(USUARIO)).toEqual({
      version: 'riasec-v1',
      codigo: 'IRC',
      empates: [],
      pocoDiferenciado: false,
      puntajes: { R: 75, I: 100, A: 0, S: 0, E: 0, C: 50 },
      carreras: [{ id: 'car-bio', nombre: 'Biología', codigo: 'IRC' }],
      completadoEn: '2026-12-13T10:00:00.000Z',
    });
    expect(deps.resultados.buscar).toHaveBeenCalledWith('usr-1', 'uni-1');
  });
});
