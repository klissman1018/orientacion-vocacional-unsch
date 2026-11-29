import { createServer, type Server } from 'node:http';
import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { Configuracion } from '../config/configuracion';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';

type Estado = { status: 'up' } | { status: 'down'; message: string };

async function revisar(prueba: () => Promise<unknown>): Promise<Estado> {
  try {
    await prueba();
    return { status: 'up' };
  } catch (error) {
    return { status: 'down', message: error instanceof Error ? error.message : String(error) };
  }
}

/**
 * Servidor HTTP mínimo del worker: `GET /health` en `WORKER_HEALTH_PORT`, con el mismo formato
 * que el de la API, para que Railway lo supervise. Cualquier otra ruta responde 404.
 */
@Injectable()
export class SaludWorkerServidor implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(SaludWorkerServidor.name);
  private servidor?: Server;

  constructor(
    private readonly config: Configuracion,
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async estado(): Promise<{ codigo: number; cuerpo: object }> {
    const [database, redis] = await Promise.all([
      revisar(() => this.prisma.ping()),
      revisar(async () => {
        if (!(await this.redis.ping())) throw new Error('sin PONG');
      }),
    ]);
    const info = { database, redis };
    const ok = database.status === 'up' && redis.status === 'up';
    return { codigo: ok ? 200 : 503, cuerpo: { status: ok ? 'ok' : 'error', info } };
  }

  onApplicationBootstrap(): Promise<void> {
    this.servidor = createServer((req, res) => {
      if (req.method !== 'GET' || req.url?.split('?')[0] !== '/health') {
        res.writeHead(404, { 'Content-Type': 'application/json' }).end('{"status":"not_found"}');
        return;
      }
      void this.estado().then(({ codigo, cuerpo }) => {
        res
          .writeHead(codigo, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
          .end(JSON.stringify(cuerpo));
      });
    });

    return new Promise((resolver, rechazar) => {
      this.servidor!.once('error', rechazar).listen(this.config.WORKER_HEALTH_PORT, () => {
        this.logger.log(`Salud del worker en :${this.config.WORKER_HEALTH_PORT}/health`);
        resolver();
      });
    });
  }

  onApplicationShutdown(): Promise<void> {
    return new Promise((resolver) => {
      if (!this.servidor) return resolver();
      this.servidor.close(() => resolver());
    });
  }
}
