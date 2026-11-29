import type { ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router';
import type { Rol } from '../../shared/http/tipos';
import { PantallaCarga } from '../paginas/PantallaCarga';
import { useAuth } from './contexto';
import { redireccionPara } from './redirecciones';

export interface RutaProtegidaProps {
  /** Roles con acceso. Sin sesión → `/ingresar?volver=`; rol no permitido → `/sin-permiso`. */
  roles: readonly Rol[];
  /** Si no hay hijos, renderiza la ruta anidada (`<Outlet />`). */
  children?: ReactNode;
}

/**
 * Protege un grupo de rutas en el frontend. Es solo comodidad: la autorización real la hace
 * la API con denegación por defecto (research R-07).
 */
export function RutaProtegida({ roles, children }: RutaProtegidaProps) {
  const { estado, usuario } = useAuth();
  const ubicacion = useLocation();

  // Al cerrar sesión no se redirige con `?volver=`: el proveedor lleva a `/ingresar`.
  if (estado === 'cargando' || estado === 'saliendo') return <PantallaCarga />;

  const destino = redireccionPara({
    usuario,
    ruta: `${ubicacion.pathname}${ubicacion.search}`,
    roles,
  });
  if (destino) return <Navigate to={destino} replace />;

  return children ?? <Outlet />;
}
