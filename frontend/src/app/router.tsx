import { lazy, Suspense } from 'react';
import { createBrowserRouter, Outlet, type RouteObject } from 'react-router';
import type { Rol } from '../shared/http/tipos';
import { AuthProvider } from './auth/AuthProvider';
import { RutaProtegida } from './auth/RutaProtegida';
import { LayoutPublico } from './layouts/LayoutPublico';
import { ErrorDeRuta } from './paginas/ErrorDeRuta';
import { NoEncontrado } from './paginas/NoEncontrado';
import { PantallaCarga } from './paginas/PantallaCarga';

// Un fragmento de JavaScript por grupo de rutas: quien solo se registra no descarga el panel
// de administración (LCP < 2,5 s en 4G).
const LayoutUsuario = lazy(() =>
  import('./layouts/LayoutUsuario').then((m) => ({ default: m.LayoutUsuario })),
);
const LayoutAdmin = lazy(() =>
  import('./layouts/LayoutAdmin').then((m) => ({ default: m.LayoutAdmin })),
);

export const ROLES_USUARIO: readonly Rol[] = ['postulante', 'estudiante'];
export const ROLES_ADMIN: readonly Rol[] = ['administrador'];

/** Proveedor de sesión dentro del router (usa `useNavigate`) y `Suspense` para las secciones lazy. */
function RaizApp() {
  return (
    <AuthProvider>
      <Suspense fallback={<PantallaCarga />}>
        <Outlet />
      </Suspense>
    </AuthProvider>
  );
}

/**
 * Rutas de contracts/ui-rutas.md. Cada historia registra aquí sus pantallas, en el grupo que le
 * corresponde: US1 y US2 en el público; US3 completa los grupos por rol (T116); US4 a US6 añaden
 * perfil, administración y cuenta (T126, T139 y T155).
 */
export const rutas: RouteObject[] = [
  {
    element: <RaizApp />,
    errorElement: <ErrorDeRuta />,
    children: [
      {
        element: <LayoutPublico />,
        children: [
          // `/`, `/registro/*`, `/ingresar` y `/legal/*` (US1 y US2).
          { path: '*', element: <NoEncontrado /> },
        ],
      },
      {
        element: (
          <RutaProtegida roles={ROLES_USUARIO}>
            <LayoutUsuario />
          </RutaProtegida>
        ),
        // `/inicio`, `/perfil` y `/cuenta` (US1, US4 y US2).
        children: [],
      },
      {
        element: (
          <RutaProtegida roles={ROLES_ADMIN}>
            <LayoutAdmin />
          </RutaProtegida>
        ),
        // `/admin/usuarios` y `/admin/usuarios/nuevo` (US5).
        children: [],
      },
    ],
  },
];

export function crearRouter() {
  return createBrowserRouter(rutas);
}
