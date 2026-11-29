import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import {
  HealthCheck,
  type HealthCheckResult,
  HealthCheckService,
  HealthIndicatorService,
  PrismaHealthIndicator,
} from '@nestjs/terminus';
import { Public } from '../auth/decoradores';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';

/** `GET /health` (sin el prefijo `/api/v1`): PostgreSQL (`SELECT 1`) y Redis (`PING`). */
@SkipThrottle()
@ApiTags('operacion')
@Controller('health')
export class SaludController {
  constructor(
    private readonly salud: HealthCheckService,
    private readonly indicadorPrisma: PrismaHealthIndicator,
    private readonly indicadores: HealthIndicatorService,
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  @Get()
  @Public()
  @HealthCheck({ swaggerDocumentation: true })
  verificar(): Promise<HealthCheckResult> {
    return this.salud.check([
      () => this.indicadorPrisma.pingCheck('database', this.prisma, { timeout: 2000 }),
      () => this.verificarRedis(),
    ]);
  }

  private async verificarRedis() {
    const indicador = this.indicadores.check('redis');
    try {
      return (await this.redis.ping()) ? indicador.up() : indicador.down({ message: 'sin PONG' });
    } catch {
      return indicador.down({ message: 'no responde' });
    }
  }
}
