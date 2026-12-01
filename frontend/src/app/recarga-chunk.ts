/**
 * Pestañas abiertas durante un despliegue (T045; research R-16). Workers solo sirve los archivos
 * de la versión activa: si una pestaña con la versión anterior pide un *chunk* diferido que ya no
 * existe, Vite emite `vite:preloadError`. Se recarga la página una sola vez para traer la versión
 * nueva; la sesión sobrevive porque se renueva con la cookie del refresh.
 *
 * Contra los bucles, la recarga deja una marca con la hora en `sessionStorage`: si el error se
 * repite antes de `VENTANA_MS`, no se vuelve a recargar y el error sigue su curso (pantalla de
 * error de la ruta). Pasada la ventana, un despliegue posterior puede recargar otra vez. Si el
 * almacenamiento no está disponible, no se recarga: sin marca no se puede evitar el bucle.
 */
export const CLAVE_RECARGA = 'impulsov:recarga-chunk';
export const VENTANA_MS = 60_000;

export interface DependenciasRecarga {
  ventana?: Pick<Window, 'addEventListener' | 'removeEventListener'>;
  almacen?: () => Pick<Storage, 'getItem' | 'setItem'>;
  recargar?: () => void;
  ahora?: () => number;
}

/** Registra el manejador; devuelve la función que lo quita. */
export function registrarRecargaPorChunk({
  ventana = window,
  almacen = () => window.sessionStorage,
  recargar = () => window.location.reload(),
  ahora = () => Date.now(),
}: DependenciasRecarga = {}): () => void {
  const manejar = (evento: Event) => {
    try {
      const storage = almacen();
      const anterior = Number(storage.getItem(CLAVE_RECARGA));
      if (anterior && ahora() - anterior < VENTANA_MS) return;
      storage.setItem(CLAVE_RECARGA, String(ahora()));
    } catch {
      return;
    }
    // Evita que Vite lance el error: la página se va a recargar.
    evento.preventDefault();
    recargar();
  };
  ventana.addEventListener('vite:preloadError', manejar);
  return () => ventana.removeEventListener('vite:preloadError', manejar);
}
