import { createContext, useContext } from 'react';
import type { SesionDto, UsuarioSesionDto } from '../../shared/http/tipos';

export type EstadoSesion = 'cargando' | 'anonimo' | 'autenticado';

export interface ContextoAuth {
  usuario: UsuarioSesionDto | null;
  estado: EstadoSesion;
  /** Guarda el token en memoria y los datos del usuario (tras registrarse o ingresar). */
  iniciarSesion: (sesion: SesionDto) => void;
  /** Cierra la sesión en la API, limpia el token y la caché, y lleva a `/ingresar`. */
  cerrarSesion: () => Promise<void>;
}

export const AuthContext = createContext<ContextoAuth | null>(null);

export function useAuth(): ContextoAuth {
  const contexto = useContext(AuthContext);
  if (!contexto) throw new Error('useAuth() debe usarse dentro de <AuthProvider>.');
  return contexto;
}
