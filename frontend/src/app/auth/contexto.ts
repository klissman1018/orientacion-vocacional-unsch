import { createContext, useContext } from 'react';
import type { SesionDto, UsuarioSesionDto } from '../../shared/http/tipos';

/** `saliendo`: se está cerrando la sesión y todavía no se llegó a `/ingresar`. */
export type EstadoSesion = 'cargando' | 'anonimo' | 'autenticado' | 'saliendo';

export interface OpcionesCierre {
  /**
   * Solo limpia la sesión del navegador, sin llamar a `POST /auth/logout` (por ejemplo, tras
   * pedir la eliminación de la cuenta, cuando la API ya revocó todas las sesiones).
   */
  soloLocal?: boolean;
  /** Adónde ir después (por defecto, `/ingresar`). */
  destino?: string;
}

export interface ContextoAuth {
  usuario: UsuarioSesionDto | null;
  estado: EstadoSesion;
  /** Guarda el token en memoria y los datos del usuario (tras registrarse o ingresar). */
  iniciarSesion: (sesion: SesionDto) => void;
  /** Cierra la sesión en la API, limpia el token y la caché, y lleva a `/ingresar`. */
  cerrarSesion: (opciones?: OpcionesCierre) => Promise<void>;
}

export const AuthContext = createContext<ContextoAuth | null>(null);

export function useAuth(): ContextoAuth {
  const contexto = useContext(AuthContext);
  if (!contexto) throw new Error('useAuth() debe usarse dentro de <AuthProvider>.');
  return contexto;
}
