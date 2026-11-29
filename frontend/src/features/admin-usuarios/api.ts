import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../shared/http/apiClient';
import type { EstadoCuenta, Rol } from '../../shared/http/tipos';

/** Fila de `GET /admin/usuarios`: sin preferencias, año, colegio ni consentimientos (FR-021). */
export interface UsuarioAdmin {
  id: string;
  email: string;
  nombres: string | null;
  apellidos: string | null;
  rol: Rol;
  estado: Exclude<EstadoCuenta, 'anonimizada'>;
  createdAt: string;
  ultimoAcceso: string | null;
}

export interface PaginaUsuarios {
  items: UsuarioAdmin[];
  pagina: number;
  tamano: number;
  total: number;
}

export interface FiltrosUsuarios {
  q?: string;
  rol?: Rol;
  estado?: UsuarioAdmin['estado'];
  pagina: number;
}

export interface DatosNuevoUsuario {
  rol: 'orientador' | 'administrador';
  email: string;
  nombres: string;
  apellidos: string;
  passwordTemporal: string;
}

export const TAMANO_PAGINA = 20;
export const CLAVE_USUARIOS = ['admin', 'usuarios'] as const;

export function listar(filtros: FiltrosUsuarios, signal?: AbortSignal): Promise<PaginaUsuarios> {
  const consulta = new URLSearchParams({
    pagina: String(filtros.pagina),
    tamano: String(TAMANO_PAGINA),
  });
  if (filtros.q) consulta.set('q', filtros.q);
  if (filtros.rol) consulta.set('rol', filtros.rol);
  if (filtros.estado) consulta.set('estado', filtros.estado);
  return api<PaginaUsuarios>(`/admin/usuarios?${consulta.toString()}`, { signal });
}

export function crear(datos: DatosNuevoUsuario): Promise<UsuarioAdmin> {
  return api<UsuarioAdmin>('/admin/usuarios', { metodo: 'POST', cuerpo: datos });
}

export function suspender(id: string): Promise<UsuarioAdmin> {
  return api<UsuarioAdmin>(`/admin/usuarios/${id}/suspender`, { metodo: 'POST' });
}

export function reactivar(id: string): Promise<UsuarioAdmin> {
  return api<UsuarioAdmin>(`/admin/usuarios/${id}/reactivar`, { metodo: 'POST' });
}

export function asignarPasswordTemporal(datos: {
  id: string;
  passwordTemporal: string;
}): Promise<void> {
  return api<void>(`/admin/usuarios/${datos.id}/password-temporal`, {
    metodo: 'POST',
    cuerpo: { passwordTemporal: datos.passwordTemporal },
  });
}

/** Mientras llega la página nueva se sigue viendo la anterior (sin parpadeo). */
export function useUsuarios(filtros: FiltrosUsuarios) {
  return useQuery({
    queryKey: [...CLAVE_USUARIOS, filtros],
    queryFn: ({ signal }) => listar(filtros, signal),
    placeholderData: keepPreviousData,
  });
}

/** Cada cambio vuelve a pedir el listado (`['admin','usuarios']`). */
function useMutacionUsuarios<TDatos, TResultado>(fn: (datos: TDatos) => Promise<TResultado>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: CLAVE_USUARIOS }),
  });
}

export const useCrearUsuario = () => useMutacionUsuarios(crear);
export const useSuspender = () => useMutacionUsuarios(suspender);
export const useReactivar = () => useMutacionUsuarios(reactivar);
export const useAsignarPasswordTemporal = () => useMutacionUsuarios(asignarPasswordTemporal);
