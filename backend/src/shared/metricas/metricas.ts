import { Counter, collectDefaultMetrics, Histogram, Registry } from 'prom-client';

/** Registro propio (no el global), para que las pruebas puedan crear varias aplicaciones. */
export class MetricasHttp {
  readonly registro = new Registry();

  readonly duracion = new Histogram({
    name: 'http_request_duration_seconds',
    help: 'Duración de las peticiones HTTP en segundos',
    labelNames: ['metodo', 'ruta', 'estado'] as const,
    buckets: [0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
    registers: [this.registro],
  });

  readonly errores = new Counter({
    name: 'http_request_errors_total',
    help: 'Peticiones HTTP que terminaron con un estado 5xx',
    labelNames: ['metodo', 'ruta', 'estado'] as const,
    registers: [this.registro],
  });

  constructor() {
    collectDefaultMetrics({ register: this.registro });
  }
}
