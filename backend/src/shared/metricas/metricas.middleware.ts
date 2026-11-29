import { Injectable, type NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { MetricasHttp } from './metricas';

/**
 * Mide la latencia de cada petición al terminar la respuesta. Es un middleware, y no un
 * interceptor de Nest, para medir también lo que rechazan los guards (401, 403 y 429).
 * La etiqueta `ruta` es el patrón (`/api/v1/carreras/opciones`), no la URL, para acotar la
 * cardinalidad; una ruta inexistente se agrupa como `no_encontrada`.
 */
@Injectable()
export class MetricasMiddleware implements NestMiddleware {
  constructor(private readonly metricas: MetricasHttp) {}

  use(req: Request, res: Response, next: NextFunction): void {
    const fin = this.metricas.duracion.startTimer();
    res.once('finish', () => {
      const patron = (req.route as { path?: string } | undefined)?.path;
      const ruta = patron ? `${req.baseUrl}${patron}` : 'no_encontrada';
      const etiquetas = { metodo: req.method, ruta, estado: String(res.statusCode) };
      fin(etiquetas);
      if (res.statusCode >= 500) this.metricas.errores.inc(etiquetas);
    });
    next();
  }
}
