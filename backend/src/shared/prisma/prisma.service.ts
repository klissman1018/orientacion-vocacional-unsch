import { Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

/**
 * Cliente de Prisma compartido. El tamaño del pool se fija con `connection_limit` en
 * `DATABASE_URL` (principio VI). La desconexión ocurre en `enableShutdownHooks` (SIGTERM).
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor() {
    super({
      log: [
        { emit: 'stdout', level: 'warn' },
        { emit: 'stdout', level: 'error' },
      ],
    });
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }

  /** Consulta mínima para la salud (`SELECT 1`). */
  async ping(): Promise<void> {
    await this.$queryRaw`SELECT 1`;
  }
}
