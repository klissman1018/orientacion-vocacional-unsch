import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import type { Rol } from '../../shared/http/tipos';
import { AuthContext, type ContextoAuth } from '../auth/contexto';
import { SinPermiso } from './SinPermiso';

function renderizar(rol: Rol | null) {
  const auth: ContextoAuth = {
    usuario: rol
      ? {
          id: 'u1',
          email: 'persona@correo.com',
          rol,
          universidad: { id: 'un1', slug: 'unsch', nombre: 'UNSCH' },
          nombres: null,
          debeCambiarPassword: false,
          requiereTutor: false,
          documentosPendientes: [],
          perfil: null,
          eliminacion: null,
        }
      : null,
    estado: rol ? 'autenticado' : 'anonimo',
    iniciarSesion: vi.fn(),
    cerrarSesion: vi.fn(),
  };
  render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={['/sin-permiso']}>
        <SinPermiso />
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

describe('SinPermiso', () => {
  it('explica que no tiene permiso, con un solo h1', () => {
    renderizar('postulante');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'No tienes permiso para ver esta página.',
    );
  });

  it.each([
    ['postulante', '/inicio'],
    ['estudiante', '/inicio'],
    ['orientador', '/orientador'],
    ['administrador', '/admin/usuarios'],
  ] as const)('"Ir a mi inicio" lleva al inicio del %s', (rol, destino) => {
    renderizar(rol);
    expect(screen.getByRole('link', { name: 'Ir a mi inicio' })).toHaveAttribute('href', destino);
  });

  it('sin sesión, lleva a la bienvenida', () => {
    renderizar(null);
    expect(screen.getByRole('link', { name: 'Ir a mi inicio' })).toHaveAttribute('href', '/');
  });
});
