import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../shared/http/apiClient';
import { ErrorApi } from '../../shared/http/problema';

export type Dimension = 'R' | 'I' | 'A' | 'S' | 'E' | 'C';

/** `GET /test-vocacional/cuestionario` (specs/003-test-riasec). */
export interface Cuestionario {
  version: string;
  escala: { valor: number; texto: string }[];
  items: { id: number; texto: string }[];
}

/** `Resultado` de specs/003-test-riasec. */
export interface ResultadoTest {
  version: string;
  codigo: string;
  empates: Dimension[];
  pocoDiferenciado: boolean;
  puntajes: Record<Dimension, number>;
  carreras: { id: string; nombre: string; codigo: string }[];
  completadoEn: string;
}

export const CLAVE_CUESTIONARIO = ['test-vocacional', 'cuestionario'] as const;
export const CLAVE_RESULTADO = ['test-vocacional', 'resultado'] as const;

export function obtenerCuestionario(): Promise<Cuestionario> {
  return api<Cuestionario>('/test-vocacional/cuestionario');
}

/** El último resultado, o `null` si todavía no hizo el test (404 `sin_resultado`). */
export async function obtenerResultado(): Promise<ResultadoTest | null> {
  try {
    return await api<ResultadoTest>('/test-vocacional/resultado');
  } catch (error) {
    if (error instanceof ErrorApi && error.code === 'sin_resultado') return null;
    throw error;
  }
}

export function enviarRespuestas(datos: {
  version: string;
  respuestas: number[];
}): Promise<ResultadoTest> {
  return api<ResultadoTest>('/test-vocacional/respuestas', { metodo: 'POST', cuerpo: datos });
}

export function useCuestionario() {
  // Es una constante versionada: no cambia mientras la persona responde.
  return useQuery({
    queryKey: CLAVE_CUESTIONARIO,
    queryFn: obtenerCuestionario,
    staleTime: Infinity,
  });
}

export function useResultadoTest() {
  return useQuery({ queryKey: CLAVE_RESULTADO, queryFn: obtenerResultado });
}

export function useEnviarRespuestas() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: enviarRespuestas,
    onSuccess: (resultado) => queryClient.setQueryData(CLAVE_RESULTADO, resultado),
  });
}
