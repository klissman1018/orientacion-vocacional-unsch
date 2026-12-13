/**
 * Respuestas del test mientras se responde (specs/003-test-riasec, recorte 1): viven solo en
 * `sessionStorage` y se envían todas al final. Se borran al enviar y al cerrar sesión; si la
 * persona cierra la pestaña, empieza de nuevo.
 */

export const CLAVE_ALMACEN = 'ruta-wari:test-vocacional';
export const TAMANO_PAGINA = 6;

/** `null` = sin responder. */
export type Respuestas = (number | null)[];

interface Guardado {
  version: string;
  respuestas: Respuestas;
}

function almacen(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    // Navegación privada estricta o almacenamiento bloqueado: se responde sin guardar.
    return null;
  }
}

/** Respuestas guardadas de esta versión, o todas vacías (descarta las de otra versión). */
export function leerRespuestas(version: string, total: number): Respuestas {
  const vacias: Respuestas = Array.from({ length: total }, () => null);
  const texto = almacen()?.getItem(CLAVE_ALMACEN);
  if (!texto) return vacias;
  try {
    const guardado = JSON.parse(texto) as Guardado;
    const validas =
      guardado.version === version &&
      Array.isArray(guardado.respuestas) &&
      guardado.respuestas.length === total &&
      guardado.respuestas.every((r) => r === null || (Number.isInteger(r) && r >= 1 && r <= 5));
    return validas ? guardado.respuestas : vacias;
  } catch {
    return vacias;
  }
}

export function guardarRespuestas(version: string, respuestas: Respuestas): void {
  try {
    almacen()?.setItem(CLAVE_ALMACEN, JSON.stringify({ version, respuestas } satisfies Guardado));
  } catch {
    // Sin espacio o bloqueado: se sigue respondiendo en memoria.
  }
}

export function borrarRespuestas(): void {
  try {
    almacen()?.removeItem(CLAVE_ALMACEN);
  } catch {
    // Nada que borrar.
  }
}

export function totalPaginas(total: number): number {
  return Math.ceil(total / TAMANO_PAGINA);
}

/** Índices (base 0) de los ítems de la página (base 0). */
export function indicesDePagina(pagina: number, total: number): number[] {
  const desde = pagina * TAMANO_PAGINA;
  return Array.from({ length: Math.min(TAMANO_PAGINA, total - desde) }, (_, i) => desde + i);
}

/** Índices sin responder de la página. */
export function faltantesDePagina(respuestas: Respuestas, pagina: number): number[] {
  return indicesDePagina(pagina, respuestas.length).filter((i) => respuestas[i] === null);
}

/** Primera página con algo sin responder (para retomar); la última si todo está respondido. */
export function paginaParaRetomar(respuestas: Respuestas): number {
  const total = totalPaginas(respuestas.length);
  for (let pagina = 0; pagina < total; pagina++) {
    if (faltantesDePagina(respuestas, pagina).length > 0) return pagina;
  }
  return Math.max(total - 1, 0);
}

export function cantidadRespondidas(respuestas: Respuestas): number {
  return respuestas.filter((r) => r !== null).length;
}
