import { type MiddlewareConsumer, Module, type NestModule, RequestMethod } from '@nestjs/common';
import { MetricasController } from './metricas.controller';
import { MetricasHttp } from './metricas';
import { MetricasMiddleware } from './metricas.middleware';

@Module({
  controllers: [MetricasController],
  providers: [{ provide: MetricasHttp, useFactory: () => new MetricasHttp() }],
})
export class MetricasModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    // Sintaxis de path-to-regexp 8 (Nest 11): `{*splat}` incluye la raíz.
    consumer.apply(MetricasMiddleware).forRoutes({ path: '{*splat}', method: RequestMethod.ALL });
  }
}
