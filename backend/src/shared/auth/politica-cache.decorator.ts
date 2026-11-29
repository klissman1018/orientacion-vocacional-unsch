import { SetMetadata } from '@nestjs/common';

export const CLAVE_POLITICA_CACHE = 'cache:politica';

/** `no-store` (por defecto) o caché en el *edge* con `s-maxage` y `stale-while-revalidate`. */
export type PoliticaCacheValor = 'no-store' | { edge: number; swr: number };

/** Política de caché HTTP de la ruta (principio VII). Sin el decorador se responde `no-store`. */
export const PoliticaCache = (politica: PoliticaCacheValor): MethodDecorator & ClassDecorator =>
  SetMetadata(CLAVE_POLITICA_CACHE, politica);

export function cabeceraCacheControl(politica: PoliticaCacheValor | undefined): string {
  if (!politica || politica === 'no-store') return 'no-store';
  return `public, s-maxage=${politica.edge}, stale-while-revalidate=${politica.swr}`;
}
