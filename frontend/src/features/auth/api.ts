import { useMutation, useQuery } from '@tanstack/react-query';
import { api } from '../../shared/http/apiClient';
import type { SesionDto, UsuarioSesionDto } from '../../shared/http/tipos';

/** Cuerpo de `POST /auth/registro` (contracts/api-v1.md). */
export interface DatosRegistro {
  rol: 'postulante' | 'estudiante';
  email: string;
  password: string;
  anioNacimiento: number;
  consentimientos: { terminosVersion: number; privacidadVersion: number };
  declaracionTutor?: boolean;
  emailTutor?: string;
}

export const CLAVE_SESION = ['sesion'] as const;

export function registrar(datos: DatosRegistro): Promise<SesionDto> {
  return api<SesionDto>('/auth/registro', { metodo: 'POST', cuerpo: datos, autenticar: false });
}

export function obtenerSesion(): Promise<UsuarioSesionDto> {
  return api<UsuarioSesionDto>('/auth/sesion');
}

export function useRegistrar() {
  return useMutation({ mutationFn: registrar });
}

/** Datos actualizados de la sesión (avance del perfil, pendientes). Parte de lo que ya se sabe. */
export function useSesion(inicial?: UsuarioSesionDto | null) {
  return useQuery({
    queryKey: CLAVE_SESION,
    queryFn: obtenerSesion,
    initialData: inicial ?? undefined,
    // Los datos iniciales vienen del ingreso: se revalidan en segundo plano al abrir la pantalla.
    initialDataUpdatedAt: 0,
  });
}
