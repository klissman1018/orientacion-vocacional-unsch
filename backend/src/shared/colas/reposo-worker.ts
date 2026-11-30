import { WorkerHost } from '@nestjs/bullmq';
import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { DiscoveryService } from '@nestjs/core';
import { Configuracion } from '../config/configuracion';

export const MENSAJE_REPOSO = (minutos: number): string =>
  `Sin trabajos en ${minutos} min: el worker de staging se detiene`;

/**
 * Cuenta el tiempo sin trabajos. Mientras haya un trabajo en curso no corre; al terminar el
 * último, vuelve a empezar. Llama a `alAgotarse` una sola vez.
 */
export class ContadorReposo {
  private temporizador?: NodeJS.Timeout;
  private enCurso = 0;
  private agotado = false;

  constructor(
    private readonly limiteMs: number,
    private readonly alAgotarse: () => void,
  ) {}

  iniciar(): void {
    this.reiniciar();
  }

  trabajoIniciado(): void {
    this.enCurso += 1;
    this.parar();
  }

  trabajoTerminado(): void {
    this.enCurso = Math.max(0, this.enCurso - 1);
    if (this.enCurso === 0) this.reiniciar();
  }

  detener(): void {
    this.agotado = true;
    this.parar();
  }

  private reiniciar(): void {
    this.parar();
    if (this.agotado) return;
    this.temporizador = setTimeout(() => {
      this.agotado = true;
      this.alAgotarse();
    }, this.limiteMs);
    // No mantiene vivo el proceso por sí solo.
    this.temporizador.unref?.();
  }

  private parar(): void {
    if (this.temporizador) clearTimeout(this.temporizador);
    this.temporizador = undefined;
  }
}

/**
 * Salida por inactividad del worker de staging (F02, research R-08). Un worker de BullMQ consulta
 * Redis cada pocos segundos, así que ni él ni Redis se dormirían nunca. Con `WORKER_REPOSO_MIN`
 * (solo staging; la configuración lo prohíbe en producción), tras ese tiempo sin trabajos el
 * worker se detiene con código 0 y Railway no lo reinicia (política `ON_FAILURE`). Vuelve con el
 * siguiente despliegue o con `despertar-staging.yml`; los trabajos diferidos se recogen entonces.
 */
@Injectable()
export class ReposoWorker implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(ReposoWorker.name);
  private contador?: ContadorReposo;
  private salir: () => Promise<void> = async () => undefined;

  constructor(
    private readonly config: Configuracion,
    private readonly descubrimiento: DiscoveryService,
  ) {}

  /** Qué hacer al agotarse el tiempo; lo fija `worker.ts` (cerrar la aplicación y salir). */
  alAgotarse(salir: () => Promise<void>): void {
    this.salir = salir;
  }

  onApplicationBootstrap(): void {
    const minutos = this.config.WORKER_REPOSO_MIN;
    if (!minutos) return;

    this.contador = new ContadorReposo(minutos * 60_000, () => {
      this.logger.log(MENSAJE_REPOSO(minutos));
      void this.salir();
    });
    const workers = this.descubrimiento
      .getProviders()
      .map((envoltura) => envoltura.instance as unknown)
      .filter((instancia): instancia is WorkerHost => instancia instanceof WorkerHost)
      .map((procesador) => procesador.worker);
    for (const worker of workers) {
      worker.on('active', () => this.contador?.trabajoIniciado());
      worker.on('completed', () => this.contador?.trabajoTerminado());
      worker.on('failed', () => this.contador?.trabajoTerminado());
    }
    this.contador.iniciar();
    this.logger.log(
      `Reposo activado: el worker se detendrá tras ${minutos} min sin trabajos (${workers.length} cola(s)).`,
    );
  }

  onApplicationShutdown(): void {
    this.contador?.detener();
  }
}

/**
 * Cierre ordenado al agotarse el reposo: `app.close()` cierra las colas de BullMQ, Prisma, Redis
 * y el servidor de salud; después, salida con 0. Si el cierre falla, sale con 1 para que Railway
 * lo reinicie.
 */
export function crearSalidaPorReposo(
  app: { close(): Promise<void> },
  salir: (codigo: number) => void = (codigo) => process.exit(codigo),
): () => Promise<void> {
  return async () => {
    try {
      await app.close();
      salir(0);
    } catch {
      salir(1);
    }
  };
}
