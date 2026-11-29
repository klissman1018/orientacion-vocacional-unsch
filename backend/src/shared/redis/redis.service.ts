import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';
import { Configuracion } from '../config/configuracion';
import { estrategiaReconexion, opcionesDesdeUrl } from './opciones-redis';

export interface DefinicionScript {
  numberOfKeys: number;
  lua: string;
}

/** Tiempo máximo de un comando: si Redis no responde, se falla rápido (y cerrado). */
const TIMEOUT_COMANDO_MS = 1500;

/**
 * Conexión compartida a Redis (rate limiting, bloqueo por intentos, revocación y caché).
 * BullMQ usa su propia conexión (ver `colas.module.ts`).
 */
@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  readonly cliente: Redis;

  constructor(config: Configuracion) {
    this.cliente = new Redis({
      ...opcionesDesdeUrl(config.REDIS_URL),
      connectionName: 'orientacion-api',
      maxRetriesPerRequest: 1,
      commandTimeout: TIMEOUT_COMANDO_MS,
      retryStrategy: estrategiaReconexion,
    });
    this.cliente.on('error', (error: Error) => {
      this.logger.warn(`Redis: ${error.message}`);
    });
  }

  /** Registra un script Lua como comando propio (`cliente[nombre](...)`), atómico en Redis. */
  definirScript(nombre: string, definicion: DefinicionScript): void {
    if (typeof (this.cliente as unknown as Record<string, unknown>)[nombre] === 'function') return;
    this.cliente.defineCommand(nombre, definicion);
  }

  /** `true` si Redis responde `PONG`. */
  async ping(): Promise<boolean> {
    return (await this.cliente.ping()) === 'PONG';
  }

  async onModuleDestroy(): Promise<void> {
    try {
      await this.cliente.quit();
    } catch {
      this.cliente.disconnect();
    }
  }
}
