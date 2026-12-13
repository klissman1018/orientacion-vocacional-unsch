import { useMutation, useQuery } from '@tanstack/react-query';
import { api } from '../../shared/http/apiClient';
import type { SesionDto, TipoDocumentoLegal } from '../../shared/http/tipos';

export interface DocumentoVigente {
  version: number;
  titulo: string;
  /** Markdown. */
  contenido: string;
  publicadoAt: string;
}

export type Vigentes = Partial<Record<TipoDocumentoLegal, DocumentoVigente>>;

export interface VersionesAceptadas {
  terminosVersion: number;
  privacidadVersion: number;
  /** Obligatoria (true) si `usuario.requiereTutor` (FR-012 de F05b). */
  declaracionTutor?: boolean;
}

export function obtenerVigentes(universidad?: string): Promise<Vigentes> {
  const consulta = universidad ? `?universidad=${encodeURIComponent(universidad)}` : '';
  return api<Vigentes>(`/documentos-legales/vigentes${consulta}`, { autenticar: false });
}

/** La API responde la sesión con un token nuevo, ya sin documentos pendientes. */
export function aceptarDocumentos(versiones: VersionesAceptadas): Promise<SesionDto> {
  return api<SesionDto>('/consentimientos', { metodo: 'POST', cuerpo: versiones });
}

export function useVigentes(universidad?: string) {
  return useQuery({
    queryKey: ['legal', 'vigentes', universidad ?? 'por-defecto'],
    queryFn: () => obtenerVigentes(universidad),
    // Igual que la caché del edge y de Redis (10 min).
    staleTime: 10 * 60 * 1000,
  });
}

export function useAceptarDocumentos() {
  return useMutation({ mutationFn: aceptarDocumentos });
}

const FORMATO_FECHA = new Intl.DateTimeFormat('es-PE', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'America/Lima',
});

/** "Versión 2, publicada el 28 de noviembre de 2026". */
export function describirVersion(documento: DocumentoVigente): string {
  return `Versión ${documento.version}, publicada el ${FORMATO_FECHA.format(new Date(documento.publicadoAt))}`;
}

export const NOMBRE_DOCUMENTO: Record<TipoDocumentoLegal, string> = {
  terminos: 'los términos de uso',
  privacidad: 'la política de privacidad',
};
