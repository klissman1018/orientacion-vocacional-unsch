import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import type { Rol, UsuarioSesionDto } from '../../shared/http/tipos';
import { AuthContext, type ContextoAuth, type EstadoSesion } from './contexto';
import { rutaIngresar } from './redirecciones';
import { RutaProtegida } from './RutaProtegida';

const ROLES_USUARIO: readonly Rol[] = ['postulante', 'estudiante'];
const ROLES_ADMIN: readonly Rol[] = ['administrador'];

function usuario(rol: Rol): UsuarioSesionDto {
  return {
    id: 'u1',
    email: 'persona@correo.com',
    rol,
    universidad: { id: 'un1', slug: 'unsch', nombre: 'UNSCH' },
    nombres: null,
    debeCambiarPassword: false,
    requiereTutor: false,
    documentosPendientes: [],
    perfil: rol === 'postulante' || rol === 'estudiante' ? { porcentaje: 0, faltantes: [] } : null,
    eliminacion: null,
  };
}

/** Muestra la ruta a la que se llegó, con su `search`, para comprobar las redirecciones. */
function Destino({ nombre }: { nombre: string }) {
  const { pathname, search } = useLocation();
  return (
    <p>
      {nombre}: {pathname}
      {search}
    </p>
  );
}

function renderizar(ruta: string, sesion: UsuarioSesionDto | null, estado?: EstadoSesion) {
  const auth: ContextoAuth = {
    usuario: sesion,
    estado: estado ?? (sesion ? 'autenticado' : 'anonimo'),
    iniciarSesion: vi.fn(),
    cerrarSesion: vi.fn(),
  };
  render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[ruta]}>
        <Routes>
          <Route element={<RutaProtegida roles={ROLES_USUARIO} />}>
            <Route path="/perfil" element={<p>Pantalla de perfil</p>} />
          </Route>
          <Route element={<RutaProtegida roles={ROLES_ADMIN} />}>
            <Route path="/admin/usuarios" element={<p>Pantalla de usuarios</p>} />
          </Route>
          <Route path="/ingresar" element={<Destino nombre="Ingresar" />} />
          <Route path="/sin-permiso" element={<Destino nombre="Sin permiso" />} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

describe('RutaProtegida', () => {
  it('sin sesión → /ingresar?volver=/perfil', () => {
    renderizar('/perfil', null);
    expect(screen.getByText('Ingresar: /ingresar?volver=%2Fperfil')).toBeInTheDocument();
    expect(screen.queryByText('Pantalla de perfil')).toBeNull();
  });

  it('conserva la búsqueda de la ruta pedida en volver', () => {
    renderizar('/perfil?seccion=colegio', null);
    expect(
      screen.getByText('Ingresar: /ingresar?volver=%2Fperfil%3Fseccion%3Dcolegio'),
    ).toBeInTheDocument();
  });

  it('postulante en una ruta de administrador → /sin-permiso', () => {
    renderizar('/admin/usuarios', usuario('postulante'));
    expect(screen.getByText('Sin permiso: /sin-permiso')).toBeInTheDocument();
    expect(screen.queryByText('Pantalla de usuarios')).toBeNull();
  });

  it('orientador en una ruta de postulante → /sin-permiso', () => {
    renderizar('/perfil', usuario('orientador'));
    expect(screen.getByText('Sin permiso: /sin-permiso')).toBeInTheDocument();
  });

  it('administrador en /admin/usuarios → se renderiza', () => {
    renderizar('/admin/usuarios', usuario('administrador'));
    expect(screen.getByText('Pantalla de usuarios')).toBeInTheDocument();
  });

  it('mientras se recupera la sesión no redirige ni muestra la pantalla', () => {
    renderizar('/admin/usuarios', null, 'cargando');
    expect(screen.queryByText('Pantalla de usuarios')).toBeNull();
    expect(screen.queryByText(/Ingresar:/)).toBeNull();
  });
});

describe('rutaIngresar (volver solo interno)', () => {
  it('descarta un volver que no es una ruta interna', () => {
    for (const externo of [
      '//atacante.example',
      '/\\atacante.example',
      'https://atacante.example',
    ]) {
      expect(rutaIngresar(externo)).toBe('/ingresar');
    }
  });

  it('conserva una ruta interna', () => {
    expect(rutaIngresar('/perfil')).toBe('/ingresar?volver=%2Fperfil');
  });
});
