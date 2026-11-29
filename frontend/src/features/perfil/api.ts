import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../shared/http/apiClient';
import type { SesionDto } from '../../shared/http/tipos';
import * as token from '../../shared/http/token';
import { CLAVE_SESION } from '../auth/api';

export type Modalidad = 'presencial' | 'semipresencial' | 'sin_preferencia';
export type Sede = 'huamanga' | 'otra' | 'sin_preferencia';

export interface Preferencias {
  modalidad: Modalidad;
  sede: Sede;
  notificaciones: boolean;
}

/** `GET /perfil` (contracts/api-v1.md). */
export interface Perfil {
  nombres: string | null;
  apellidos: string | null;
  anioNacimiento: number | null;
  colegioProcedencia: string | null;
  carrera: { id: string; nombre: string } | null;
  ciclo: number | null;
  preferencias: Preferencias | null;
  avance: { porcentaje: number; faltantes: string[] };
}

/** Cuerpo de `PATCH /perfil`: solo los campos de la sección; `null` borra. */
export type CambiosPerfil = Partial<{
  nombres: string | null;
  apellidos: string | null;
  colegioProcedencia: string | null;
  carreraId: string | null;
  ciclo: number | null;
  preferencias: Preferencias | null;
}>;

export interface DatosCambioAEstudiante {
  carreraId?: string;
  ciclo?: number;
}

export const CLAVE_PERFIL = ['perfil'] as const;

export function obtenerPerfil(): Promise<Perfil> {
  return api<Perfil>('/perfil');
}

export function actualizarPerfil(cambios: CambiosPerfil): Promise<Perfil> {
  return api<Perfil>('/perfil', { metodo: 'PATCH', cuerpo: cambios });
}

/** `POST /perfil/rol`: responde la sesión con un token nuevo de rol estudiante. */
export function cambiarAEstudiante(datos: DatosCambioAEstudiante): Promise<SesionDto> {
  return api<SesionDto>('/perfil/rol', { metodo: 'POST', cuerpo: { rol: 'estudiante', ...datos } });
}

export function usePerfil() {
  return useQuery({ queryKey: CLAVE_PERFIL, queryFn: obtenerPerfil });
}

/** Guarda una sección. El avance del inicio y el saludo de Wari se actualizan (`['sesion']`). */
export function useActualizarPerfil() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: actualizarPerfil,
    onSuccess: (perfil) => {
      queryClient.setQueryData(CLAVE_PERFIL, perfil);
      void queryClient.invalidateQueries({ queryKey: CLAVE_SESION });
    },
  });
}

export function useCambiarAEstudiante() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: cambiarAEstudiante,
    onSuccess: (sesion) => {
      // El token anterior quedó revocado: se guarda el nuevo antes de volver a pedir los datos.
      token.guardar(sesion.accessToken);
      void queryClient.invalidateQueries({ queryKey: CLAVE_PERFIL });
      void queryClient.invalidateQueries({ queryKey: CLAVE_SESION });
    },
  });
}
