import { afterEach, describe, expect, it, vi } from 'vitest';
import { CLAVE_RECARGA, registrarRecargaPorChunk, VENTANA_MS } from './recarga-chunk';

/** Almacén en memoria con la interfaz mínima de `sessionStorage`. */
function almacenEnMemoria() {
  const datos = new Map<string, string>();
  return {
    getItem: (clave: string) => datos.get(clave) ?? null,
    setItem: (clave: string, valor: string) => void datos.set(clave, valor),
    datos,
  };
}

function errorDePrecarga(): Event {
  return new Event('vite:preloadError', { cancelable: true });
}

describe('registrarRecargaPorChunk', () => {
  let quitar: (() => void) | undefined;
  afterEach(() => quitar?.());

  it('ante vite:preloadError recarga una vez, deja la marca y cancela el error', () => {
    const almacen = almacenEnMemoria();
    const recargar = vi.fn();
    quitar = registrarRecargaPorChunk({ almacen: () => almacen, recargar, ahora: () => 1000 });

    const evento = errorDePrecarga();
    window.dispatchEvent(evento);

    expect(recargar).toHaveBeenCalledTimes(1);
    expect(evento.defaultPrevented).toBe(true);
    expect(almacen.datos.get(CLAVE_RECARGA)).toBe('1000');
  });

  it('no recarga en bucle: si el error se repite dentro de la ventana, no recarga', () => {
    const almacen = almacenEnMemoria();
    const recargar = vi.fn();
    let ahora = 1000;
    quitar = registrarRecargaPorChunk({ almacen: () => almacen, recargar, ahora: () => ahora });

    window.dispatchEvent(errorDePrecarga());
    ahora += 5_000; // la página recargada vuelve a fallar enseguida
    const repetido = errorDePrecarga();
    window.dispatchEvent(repetido);

    expect(recargar).toHaveBeenCalledTimes(1);
    expect(repetido.defaultPrevented).toBe(false);
  });

  it('pasada la ventana, un despliegue posterior puede recargar otra vez', () => {
    const almacen = almacenEnMemoria();
    almacen.setItem(CLAVE_RECARGA, '1000');
    const recargar = vi.fn();
    quitar = registrarRecargaPorChunk({
      almacen: () => almacen,
      recargar,
      ahora: () => 1000 + VENTANA_MS,
    });

    window.dispatchEvent(errorDePrecarga());

    expect(recargar).toHaveBeenCalledTimes(1);
  });

  it('si sessionStorage no está disponible, no recarga ni lanza', () => {
    const recargar = vi.fn();
    quitar = registrarRecargaPorChunk({
      almacen: () => {
        throw new DOMException('bloqueado', 'SecurityError');
      },
      recargar,
    });

    const evento = errorDePrecarga();
    expect(() => window.dispatchEvent(evento)).not.toThrow();
    expect(recargar).not.toHaveBeenCalled();
    expect(evento.defaultPrevented).toBe(false);
  });

  it('la función devuelta quita el manejador', () => {
    const recargar = vi.fn();
    registrarRecargaPorChunk({ almacen: () => almacenEnMemoria(), recargar })();

    window.dispatchEvent(errorDePrecarga());

    expect(recargar).not.toHaveBeenCalled();
  });
});
