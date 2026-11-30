import { EventEmitter } from 'node:events';
import type { DiscoveryService } from '@nestjs/core';
import { WorkerHost } from '@nestjs/bullmq';
import type { Configuracion } from './shared/config/configuracion';
import {
  ContadorReposo,
  crearSalidaPorReposo,
  MENSAJE_REPOSO,
  ReposoWorker,
} from './shared/colas/reposo-worker';

const MINUTO = 60_000;

/** Procesador simulado: `worker` es un EventEmitter como el Worker de BullMQ. */
class ProcesadorFalso extends WorkerHost {
  readonly emisor = new EventEmitter();
  override get worker() {
    return this.emisor as never;
  }
  process(): Promise<unknown> {
    return Promise.resolve();
  }
}

function descubrimiento(instancias: unknown[]): DiscoveryService {
  return { getProviders: () => instancias.map((instance) => ({ instance })) } as never;
}

function reposo(minutos: number | undefined, procesador = new ProcesadorFalso()) {
  const servicio = new ReposoWorker(
    { WORKER_REPOSO_MIN: minutos } as Configuracion,
    descubrimiento([procesador, { otro: true }, null]),
  );
  const salir = jest.fn().mockResolvedValue(undefined);
  servicio.alAgotarse(salir);
  return { servicio, salir, emisor: procesador.emisor };
}

describe('Salida del worker por inactividad (F02, R-08)', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('con WORKER_REPOSO_MIN=15, tras 15 min sin trabajos, se detiene con un log claro', async () => {
    const { servicio, salir } = reposo(15);
    const log = jest.spyOn(servicio['logger'], 'log').mockImplementation(() => undefined);
    servicio.onApplicationBootstrap();

    jest.advanceTimersByTime(15 * MINUTO - 1);
    expect(salir).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(salir).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith(MENSAJE_REPOSO(15));
    expect(MENSAJE_REPOSO(15)).toBe('Sin trabajos en 15 min: el worker de staging se detiene');
  });

  it('cualquier trabajo reinicia el contador', () => {
    const { servicio, salir, emisor } = reposo(15);
    servicio.onApplicationBootstrap();

    jest.advanceTimersByTime(10 * MINUTO);
    emisor.emit('active');
    emisor.emit('completed');
    jest.advanceTimersByTime(10 * MINUTO);
    expect(salir).not.toHaveBeenCalled();

    emisor.emit('active');
    emisor.emit('failed');
    jest.advanceTimersByTime(14 * MINUTO);
    expect(salir).not.toHaveBeenCalled();
    jest.advanceTimersByTime(MINUTO);
    expect(salir).toHaveBeenCalledTimes(1);
  });

  it('no se detiene mientras un trabajo largo está en curso', () => {
    const { servicio, salir, emisor } = reposo(15);
    servicio.onApplicationBootstrap();

    emisor.emit('active');
    jest.advanceTimersByTime(60 * MINUTO);
    expect(salir).not.toHaveBeenCalled();
    emisor.emit('completed');
    jest.advanceTimersByTime(15 * MINUTO);
    expect(salir).toHaveBeenCalledTimes(1);
  });

  it('sin la variable, nunca sale', () => {
    const { servicio, salir, emisor } = reposo(undefined);
    servicio.onApplicationBootstrap();
    jest.advanceTimersByTime(24 * 60 * MINUTO);
    expect(salir).not.toHaveBeenCalled();
    expect(emisor.listenerCount('active')).toBe(0);
  });

  it('al cerrar la aplicación se detiene el contador', () => {
    const { servicio, salir } = reposo(15);
    servicio.onApplicationBootstrap();
    servicio.onApplicationShutdown();
    jest.advanceTimersByTime(60 * MINUTO);
    expect(salir).not.toHaveBeenCalled();
  });

  it('ContadorReposo llama una sola vez aunque el tiempo siga corriendo', () => {
    const alAgotarse = jest.fn();
    const contador = new ContadorReposo(MINUTO, alAgotarse);
    contador.iniciar();
    jest.advanceTimersByTime(10 * MINUTO);
    expect(alAgotarse).toHaveBeenCalledTimes(1);
  });
});

describe('crearSalidaPorReposo', () => {
  it('cierra la aplicación (colas, Prisma y Redis) y sale con código 0', async () => {
    const orden: string[] = [];
    const app = { close: jest.fn(async () => void orden.push('close')) };
    const salir = jest.fn((codigo: number) => void orden.push(`exit ${codigo}`));
    await crearSalidaPorReposo(app, salir)();
    expect(orden).toEqual(['close', 'exit 0']);
  });

  it('si el cierre falla, sale con código 1 (Railway lo reinicia: ON_FAILURE)', async () => {
    const app = { close: jest.fn().mockRejectedValue(new Error('redis')) };
    const salir = jest.fn();
    await crearSalidaPorReposo(app, salir)();
    expect(salir).toHaveBeenCalledWith(1);
  });
});
