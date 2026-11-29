import { timingSafeEqual } from 'node:crypto';
import { Controller, Get, Headers, Res } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { Response } from 'express';
import { Public } from '../auth/decoradores';
import { Configuracion } from '../config/configuracion';
import { CodigoError } from '../errores/codigos';
import { ProblemaException } from '../errores/problema.exception';
import { MetricasHttp } from './metricas';

function mismoToken(recibido: string, esperado: string): boolean {
  const a = Buffer.from(recibido);
  const b = Buffer.from(esperado);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * `GET /metrics` (sin prefijo) en formato Prometheus, protegido con `Bearer METRICS_TOKEN`.
 * Sin token configurado queda abierto fuera de producción y cerrado en producción.
 * Es `@Public()` para los guards porque usa su propio token, no el de una sesión.
 */
@SkipThrottle()
@ApiExcludeController()
@Controller('metrics')
export class MetricasController {
  constructor(
    private readonly metricas: MetricasHttp,
    private readonly config: Configuracion,
  ) {}

  @Get()
  @Public()
  async exponer(
    @Headers('authorization') autorizacion: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    const esperado = this.config.METRICS_TOKEN;
    if (esperado) {
      const recibido = autorizacion?.startsWith('Bearer ') ? autorizacion.slice(7) : '';
      if (!mismoToken(recibido, esperado)) throw new ProblemaException(CodigoError.SinPermiso);
    } else if (this.config.esProduccion) {
      throw new ProblemaException(CodigoError.SinPermiso);
    }

    res.setHeader('Content-Type', this.metricas.registro.contentType);
    res.send(await this.metricas.registro.metrics());
  }
}
