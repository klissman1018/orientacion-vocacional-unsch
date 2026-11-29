import { lazy, Suspense } from 'react';
import { createBrowserRouter, Navigate, Outlet, type RouteObject } from 'react-router';
import { Bienvenida } from '../features/auth/Bienvenida';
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
export const TODOS_LOS_ROLES: readonly Rol[] = [
  'postulante',
  'estudiante',
  'orientador',
  'administrador',
];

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
          // La bienvenida va en el paquete principal: es la primera pantalla (LCP).
          { index: true, element: <Bienvenida /> },
          {
            path: 'registro',
            lazy: async () => ({
              Component: (await import('../features/auth/registro/RegistroLayout')).RegistroLayout,
            }),
            children: [
              { index: true, element: <Navigate to="rol" replace /> },
              {
                path: 'rol',
                lazy: async () => ({
                  Component: (await import('../features/auth/registro/PasoRol')).PasoRol,
                }),
              },
              {
                path: 'cuenta',
                lazy: async () => ({
                  Component: (await import('../features/auth/registro/PasoCuenta')).PasoCuenta,
                }),
              },
              {
                path: 'datos',
                lazy: async () => ({
                  Component: (await import('../features/auth/registro/PasoDatos')).PasoDatos,
                }),
              },
            ],
          },
          {
            path: 'registro/menor',
            lazy: async () => ({
              Component: (await import('../features/auth/registro/RegistroMenor')).RegistroMenor,
            }),
          },
          {
            path: 'legal/terminos',
            lazy: async () => {
              const { DocumentoLegal } = await import('../features/legal/DocumentoLegal');
              return { Component: () => <DocumentoLegal tipo="terminos" /> };
            },
          },
          {
            path: 'legal/privacidad',
            lazy: async () => {
              const { DocumentoLegal } = await import('../features/legal/DocumentoLegal');
              return { Component: () => <DocumentoLegal tipo="privacidad" /> };
            },
          },
          {
            path: 'ingresar',
            lazy: async () => ({
              Component: (await import('../features/auth/Ingresar')).Ingresar,
            }),
          },
          { path: '*', element: <NoEncontrado /> },
        ],
      },
      {
        // Pantallas que se permiten con pendientes (cualquier rol con sesión).
        element: (
          <RutaProtegida roles={TODOS_LOS_ROLES}>
            <LayoutPublico />
          </RutaProtegida>
        ),
        children: [
          {
            path: 'aceptar-documentos',
            lazy: async () => ({
              Component: (await import('../features/legal/AceptarDocumentos')).AceptarDocumentos,
            }),
          },
          {
            // También es el cambio obligatorio del primer ingreso (R-14): aquí no hay navegación.
            path: 'cambiar-contrasena',
            lazy: async () => ({
              Component: (await import('../features/auth/CambiarContrasena')).CambiarContrasena,
            }),
          },
          // `/cancelar-eliminacion` (US6).
        ],
      },
      {
        element: (
          <RutaProtegida roles={ROLES_USUARIO}>
            <LayoutUsuario />
          </RutaProtegida>
        ),
        children: [
          {
            path: 'inicio',
            lazy: async () => ({
              Component: (await import('../features/inicio/InicioUsuario')).InicioUsuario,
            }),
          },
          {
            path: 'cuenta',
            lazy: async () => ({
              Component: (await import('../features/cuenta/MiCuenta')).MiCuenta,
            }),
          },
          // `/perfil` (US4).
        ],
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
