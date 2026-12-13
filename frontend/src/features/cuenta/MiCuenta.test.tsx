import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { AuthContext, type ContextoAuth } from '../../app/auth/contexto';
import { MiCuenta } from './MiCuenta';

function renderizar() {
  const contexto: ContextoAuth = {
    usuario: {
      id: 'u1',
      email: 'ana@correo.com',
      rol: 'postulante',
      universidad: { id: 'un1', slug: 'unsch', nombre: 'UNSCH' },
      nombres: 'Ana',
      debeCambiarPassword: false,
      requiereTutor: false,
      documentosPendientes: [],
      perfil: { porcentaje: 50, faltantes: [] },
      eliminacion: null,
    },
    estado: 'autenticado',
    iniciarSesion: vi.fn(),
    cerrarSesion: vi.fn(),
  };
  render(
    <AuthContext.Provider value={contexto}>
      <MemoryRouter>
        <MiCuenta />
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

describe('MiCuenta', () => {
  it('tiene una zona aparte "Eliminar mi cuenta" que lleva a /cuenta/eliminar', () => {
    renderizar();
    const zona = screen.getByRole('region', { name: 'Eliminar mi cuenta' });
    expect(within(zona).getByText(/tendrás 7 días para arrepentirte/i)).toBeInTheDocument();

    const enlace = within(zona).getByRole('link', { name: /eliminar mi cuenta/i });
    expect(enlace).toHaveAttribute('href', '/cuenta/eliminar');
    // Botón neutro: nunca la acción naranja de la pantalla.
    expect(enlace.className).not.toMatch(/primario/);
  });
});
