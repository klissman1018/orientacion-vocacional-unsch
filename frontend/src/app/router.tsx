import { lazy, Suspense } from 'react';
import { createBrowserRouter, Navigate, Outlet, type RouteObject } from 'react-router';
import { Bienvenida } from '../features/auth/Bienvenida';
import { ENTORNO } from '../shared/config/entorno';
import type { Rol } from '../shared/http/tipos';
import { AvisoStaging } from '../shared/ui/AvisoStaging';
import { AuthProvider } from './auth/AuthProvider';
import { useAuth } from './auth/contexto';
import { inicioPorRol } from './auth/redirecciones';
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
const LayoutOrientador = lazy(() =>
  import('./layouts/LayoutOrientador').then((m) => ({ default: m.LayoutOrientador })),
);
const LayoutPorRol = lazy(() =>
  import('./layouts/LayoutPorRol').then((m) => ({ default: m.LayoutPorRol })),
);

export const ROLES_USUARIO: readonly Rol[] = ['postulante', 'estudiante'];
export const ROLES_ADMIN: readonly Rol[] = ['administrador'];
export const ROLES_ORIENTADOR: readonly Rol[] = ['orientador'];
export const TODOS_LOS_ROLES: readonly Rol[] = [
  'postulante',
  'estudiante',
  'orientador',
  'administrador',
];

/**
 * Proveedor de sesión dentro del router (usa `useNavigate`) y `Suspense` para las secciones lazy.
 * Por encima de todos los layouts, la franja del entorno de pruebas (solo en staging, F02).
 */
function RaizApp() {
  return (
    <AuthProvider>
      <AvisoStaging entorno={ENTORNO.nombre} />
      <Suspense fallback={<PantallaCarga />}>
        <Outlet />
      </Suspense>
    </AuthProvider>
  );
}

/**
 * `/`: la bienvenida, o el inicio de su rol si ya hay sesión. Mientras se recupera la sesión se
 * muestra la bienvenida (es la primera pantalla y no debe esperar a la API).
 */
function Entrada() {
  const { estado, usuario } = useAuth();
  if (estado === 'autenticado' && usuario)
    return <Navigate to={inicioPorRol(usuario.rol)} replace />;
  return <Bienvenida />;
}

/**
 * Rutas de contracts/ui-rutas.md. Cada historia registra aquí sus pantallas, en el grupo que le
 * corresponde: US1 y US2 en el público; US3 completa los grupos por rol; US4 a US6 añaden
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
          { index: true, element: <Entrada /> },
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
        // Pantallas sin navegación para cualquier rol con sesión (incluidas las de pendientes).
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
          {
            path: 'sin-permiso',
            lazy: async () => ({
              Component: (await import('./paginas/SinPermiso')).SinPermiso,
            }),
          },
          {
            // Token restringido de una cuenta pendiente de eliminación (US6, FR-031a).
            path: 'cancelar-eliminacion',
            lazy: async () => ({
              Component: (await import('../features/cuenta/CancelarEliminacion'))
                .CancelarEliminacion,
            }),
          },
          {
            // Sin navegación: una sola decisión en la pantalla y, al terminar, la despedida.
            path: 'cuenta/eliminar',
            lazy: async () => ({
              Component: (await import('../features/cuenta/EliminarCuenta')).EliminarCuenta,
            }),
          },
        ],
      },
      {
        // Pantallas de todos los roles, dentro de la navegación de cada uno.
        element: (
          <RutaProtegida roles={TODOS_LOS_ROLES}>
            <LayoutPorRol />
          </RutaProtegida>
        ),
        children: [
          {
            path: 'cuenta',
            lazy: async () => ({
              Component: (await import('../features/cuenta/MiCuenta')).MiCuenta,
            }),
          },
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
            path: 'perfil',
            lazy: async () => ({
              Component: (await import('../features/perfil/PerfilPage')).PerfilPage,
            }),
          },
          {
            // F05b: test vocacional RIASEC (specs/003-test-riasec).
            path: 'test',
            lazy: async () => ({
              Component: (await import('../features/test-vocacional/TestVocacional'))
                .TestVocacional,
            }),
          },
          {
            path: 'test/resultado',
            lazy: async () => ({
              Component: (await import('../features/test-vocacional/ResultadoTest')).ResultadoTest,
            }),
          },
        ],
      },
      {
        element: (
          <RutaProtegida roles={ROLES_ADMIN}>
            <LayoutAdmin />
          </RutaProtegida>
        ),
        children: [
          { path: 'admin', element: <Navigate to="/admin/usuarios" replace /> },
          {
            path: 'admin/usuarios',
            lazy: async () => ({
              Component: (await import('../features/admin-usuarios/ListadoUsuarios'))
                .ListadoUsuarios,
            }),
          },
          {
            path: 'admin/usuarios/nuevo',
            lazy: async () => ({
              Component: (await import('../features/admin-usuarios/CrearUsuario')).CrearUsuario,
            }),
          },
          // Cualquier otra ruta de administración también exige el rol (404 solo para él).
          { path: 'admin/*', element: <NoEncontrado /> },
        ],
      },
      {
        element: (
          <RutaProtegida roles={ROLES_ORIENTADOR}>
            <LayoutOrientador />
          </RutaProtegida>
        ),
        children: [
          {
            path: 'orientador',
            lazy: async () => ({
              Component: (await import('../features/inicio/InicioOrientador')).InicioOrientador,
            }),
          },
        ],
      },
    ],
  },
];

export function crearRouter() {
  return createBrowserRouter(rutas);
}
