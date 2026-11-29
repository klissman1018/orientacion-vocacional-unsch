import { Injectable, Logger } from '@nestjs/common';
import { RedisService } from '../redis/redis.service';

const LOTE_SCAN = 200;

/**
 * Caché de datos en Redis (segundo nivel del principio VII). Si Redis falla, se calcula el valor
 * y se sirve igual: la caché nunca debe tumbar una ruta pública.
 */
@Injectable()
export class CacheService {
  private readonly logger = new Logger(CacheService.name);

  constructor(private readonly redis: RedisService) {}

  async obtenerOCalcular<T>(
    clave: string,
    ttlSegundos: number,
    calcular: () => Promise<T>,
  ): Promise<T> {
    try {
      const guardado = await this.redis.cliente.get(clave);
      if (guardado !== null) return JSON.parse(guardado) as T;
    } catch (error) {
      this.logger.warn(`Caché no disponible al leer ${clave}: ${String(error)}`);
      return calcular();
    }

    const valor = await calcular();
    try {
      await this.redis.cliente.set(clave, JSON.stringify(valor), 'EX', ttlSegundos);
    } catch (error) {
      this.logger.warn(`Caché no disponible al guardar ${clave}: ${String(error)}`);
    }
    return valor;
  }

  /** Invalida una clave exacta o todas las que empiezan con `{ prefijo }`. Devuelve cuántas borró. */
  async invalidar(objetivo: string | { prefijo: string }): Promise<number> {
    if (typeof objetivo === 'string') return this.redis.cliente.unlink(objetivo);

    const patron = `${escaparPatron(objetivo.prefijo)}*`;
    let cursor = '0';
    let borradas = 0;
    do {
      const [siguiente, claves] = await this.redis.cliente.scan(
        cursor,
        'MATCH',
        patron,
        'COUNT',
        LOTE_SCAN,
      );
      cursor = siguiente;
      if (claves.length > 0) borradas += await this.redis.cliente.unlink(...claves);
    } while (cursor !== '0');
    return borradas;
  }
}

/** Escapa los comodines de `SCAN MATCH` para que el prefijo se tome literal. */
function escaparPatron(texto: string): string {
  return texto.replace(/[*?[\]\\]/g, (c) => `\\${c}`);
}
