import { useMutation, useQuery } from '@tanstack/react-query';
import { api, refrescarSesion } from '../../shared/http/apiClient';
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

/** Cuerpo de `POST /auth/login`. */
export interface DatosIngreso {
  email: string;
  password: string;
}

export function iniciarSesion(datos: DatosIngreso): Promise<SesionDto> {
  return api<SesionDto>('/auth/login', { metodo: 'POST', cuerpo: datos, autenticar: false });
}

/** `POST /auth/logout`: revoca la sesión en el servidor (204). */
export function cerrarSesion(): Promise<void> {
  return api<void>('/auth/logout', { metodo: 'POST' });
}

/** Cuerpo de `PUT /auth/password`. */
export interface DatosCambioContrasena {
  actual: string;
  nueva: string;
}

/**
 * `PUT /auth/password` (204). Después renueva la sesión: el access token nuevo ya no lleva el
 * pendiente de cambiar la contraseña y trae los datos actualizados del usuario.
 */
export async function cambiarContrasena(datos: DatosCambioContrasena): Promise<SesionDto> {
  await api<void>('/auth/password', { metodo: 'PUT', cuerpo: datos });
  return refrescarSesion();
}

export function useIniciarSesion() {
  return useMutation({ mutationFn: iniciarSesion });
}

export function useCambiarContrasena() {
  return useMutation({ mutationFn: cambiarContrasena });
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
