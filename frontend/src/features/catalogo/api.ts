import { useQuery } from '@tanstack/react-query';
import { api } from '../../shared/http/apiClient';

export interface OpcionCarrera {
  id: string;
  nombre: string;
  areaAcademica: string;
}

interface PaginaOpciones {
  items: OpcionCarrera[];
  pagina: number;
  tamano: number;
  total: number;
}

const TAMANO = 100;

/**
 * Todas las carreras activas (`GET /carreras/opciones`, paginado): pide páginas mientras
 * `pagina * tamano < total` (contracts/api-v1.md).
 */
export async function obtenerOpcionesCarreras(universidad?: string): Promise<OpcionCarrera[]> {
  const carreras: OpcionCarrera[] = [];
  for (let pagina = 1; ; pagina += 1) {
    const consulta = new URLSearchParams({ pagina: String(pagina), tamano: String(TAMANO) });
    if (universidad) consulta.set('universidad', universidad);
    const respuesta = await api<PaginaOpciones>(`/carreras/opciones?${consulta.toString()}`, {
      autenticar: false,
    });
    carreras.push(...respuesta.items);
    if (respuesta.items.length === 0 || respuesta.pagina * respuesta.tamano >= respuesta.total) {
      return carreras;
    }
  }
}

/** `habilitado = false` evita pedirlas cuando nadie las va a elegir. */
export function useOpcionesCarreras(universidad?: string, habilitado = true) {
  return useQuery({
    enabled: habilitado,
    queryKey: ['carreras', 'opciones', universidad ?? null],
    queryFn: () => obtenerOpcionesCarreras(universidad),
    // Cambian muy poco: la API las cachea 5 minutos en el edge.
    staleTime: 5 * 60_000,
  });
}
