import { lazy } from 'react';
import { useAuth } from '../auth/contexto';

const LayoutUsuario = lazy(() =>
  import('./LayoutUsuario').then((m) => ({ default: m.LayoutUsuario })),
);
const LayoutOrientador = lazy(() =>
  import('./LayoutOrientador').then((m) => ({ default: m.LayoutOrientador })),
);
const LayoutAdmin = lazy(() => import('./LayoutAdmin').then((m) => ({ default: m.LayoutAdmin })));

/**
 * Pantallas comunes a todos los roles (por ejemplo, `/cuenta`): se muestran dentro de la
 * navegación de cada rol. Va siempre dentro de `RutaProtegida`, así que hay sesión.
 */
export function LayoutPorRol() {
  const { usuario } = useAuth();
  if (usuario?.rol === 'administrador') return <LayoutAdmin />;
  if (usuario?.rol === 'orientador') return <LayoutOrientador />;
  return <LayoutUsuario />;
}
