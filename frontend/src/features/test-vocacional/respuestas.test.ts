import { afterEach, describe, expect, it } from 'vitest';
import {
  borrarRespuestas,
  CLAVE_ALMACEN,
  cantidadRespondidas,
  faltantesDePagina,
  guardarRespuestas,
  indicesDePagina,
  leerRespuestas,
  paginaParaRetomar,
  totalPaginas,
} from './respuestas';

describe('respuestas del test en sessionStorage', () => {
  afterEach(() => sessionStorage.clear());

  it('sin nada guardado devuelve 42 vacías', () => {
    expect(leerRespuestas('riasec-v1', 42)).toEqual(Array(42).fill(null));
  });

  it('guarda y lee las respuestas de la misma versión', () => {
    const respuestas = [5, 4, null, ...Array(39).fill(null)];
    guardarRespuestas('riasec-v1', respuestas);
    expect(leerRespuestas('riasec-v1', 42)).toEqual(respuestas);
  });

  it('descarta las de otra versión, de otro largo o corruptas', () => {
    guardarRespuestas('riasec-v0', Array(42).fill(3));
    expect(leerRespuestas('riasec-v1', 42)).toEqual(Array(42).fill(null));
    guardarRespuestas('riasec-v1', Array(10).fill(3));
    expect(leerRespuestas('riasec-v1', 42)).toEqual(Array(42).fill(null));
    guardarRespuestas('riasec-v1', [...Array(41).fill(3), 9]);
    expect(leerRespuestas('riasec-v1', 42)).toEqual(Array(42).fill(null));
    sessionStorage.setItem(CLAVE_ALMACEN, '{no es json');
    expect(leerRespuestas('riasec-v1', 42)).toEqual(Array(42).fill(null));
  });

  it('borrar elimina lo guardado', () => {
    guardarRespuestas('riasec-v1', Array(42).fill(3));
    borrarRespuestas();
    expect(sessionStorage.getItem(CLAVE_ALMACEN)).toBeNull();
  });

  it('no usa localStorage', () => {
    guardarRespuestas('riasec-v1', Array(42).fill(3));
    expect(localStorage.getItem(CLAVE_ALMACEN)).toBeNull();
  });
});

describe('paginación de 7 páginas de 6', () => {
  it('42 ítems → 7 páginas', () => {
    expect(totalPaginas(42)).toBe(7);
    expect(indicesDePagina(0, 42)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(indicesDePagina(6, 42)).toEqual([36, 37, 38, 39, 40, 41]);
  });

  it('indica lo que falta de una página', () => {
    const respuestas = [1, null, 3, 4, null, 5, ...Array(36).fill(null)];
    expect(faltantesDePagina(respuestas, 0)).toEqual([1, 4]);
    expect(cantidadRespondidas(respuestas)).toBe(4);
  });

  it('retoma en la primera página incompleta, o en la última si está todo', () => {
    expect(paginaParaRetomar(Array(42).fill(null))).toBe(0);
    expect(paginaParaRetomar([...Array(12).fill(3), ...Array(30).fill(null)])).toBe(2);
    expect(paginaParaRetomar(Array(42).fill(3))).toBe(6);
  });
});
