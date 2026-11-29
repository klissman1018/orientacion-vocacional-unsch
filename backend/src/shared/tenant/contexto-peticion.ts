import { AsyncLocalStorage } from 'node:async_hooks';

/** Datos de la petición en curso, disponibles en cualquier capa sin pasarlos a mano. */
export interface ContextoPeticion {
  requestId?: string;
  ip?: string;
  universidadId?: string;
  usuarioId?: string;
}

const almacen = new AsyncLocalStorage<ContextoPeticion>();

/** Ejecuta `fn` con el contexto dado; las continuaciones asíncronas lo heredan. */
export function ejecutarConContexto<T>(contexto: ContextoPeticion, fn: () => T): T {
  return almacen.run(contexto, fn);
}

/** Contexto actual, o un objeto vacío fuera de una petición (worker, scripts, pruebas). */
export function obtenerContexto(): Readonly<ContextoPeticion> {
  return almacen.getStore() ?? {};
}

/**
 * Completa el contexto en curso; por ejemplo, el inicio de sesión fija `usuarioId` y
 * `universidadId` cuando identifica a la persona. Fuera de una petición no hace nada.
 */
export function completarContexto(datos: Partial<ContextoPeticion>): void {
  const actual = almacen.getStore();
  if (actual) Object.assign(actual, datos);
}
