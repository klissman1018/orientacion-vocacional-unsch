import { useMutation } from '@tanstack/react-query';
import { api } from '../../shared/http/apiClient';
import type { SesionDto } from '../../shared/http/tipos';

/** Días para arrepentirse (FR-031). La fecha exacta siempre la da la API. */
export const DIAS_GRACIA = 7;

/** Respuesta 202 de `POST /cuenta/eliminacion`. */
export interface EliminacionSolicitada {
  fechaAnonimizacion: string;
}

/** `POST /cuenta/eliminacion`: la API cierra todas las sesiones y borra la cookie del refresh. */
export function solicitarEliminacion(password: string): Promise<EliminacionSolicitada> {
  return api<EliminacionSolicitada>('/cuenta/eliminacion', {
    metodo: 'POST',
    cuerpo: { password },
  });
}

/** `POST /cuenta/eliminacion/cancelar` con el token restringido: devuelve una sesión normal. */
export function cancelarEliminacion(): Promise<SesionDto> {
  return api<SesionDto>('/cuenta/eliminacion/cancelar', { metodo: 'POST' });
}

export function useSolicitarEliminacion() {
  return useMutation({ mutationFn: solicitarEliminacion });
}

export function useCancelarEliminacion() {
  return useMutation({ mutationFn: cancelarEliminacion });
}

const FORMATO_FECHA = new Intl.DateTimeFormat('es-PE', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'America/Lima',
});

/** "6 de diciembre de 2026", en la hora de Lima. */
export function fechaLarga(iso: string): string {
  return FORMATO_FECHA.format(new Date(iso));
}
