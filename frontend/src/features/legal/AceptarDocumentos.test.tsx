import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext, type ContextoAuth } from '../../app/auth/contexto';
import type { UsuarioSesionDto } from '../../shared/http/tipos';
import { AceptarDocumentos } from './AceptarDocumentos';

const VIGENTES = {
  terminos: {
    version: 2,
    titulo: 'Términos',
    contenido: '# T',
    publicadoAt: '2026-11-28T15:00:00Z',
  },
  privacidad: {
    version: 1,
    titulo: 'Privacidad',
    contenido: '# P',
    publicadoAt: '2026-11-01T15:00:00Z',
  },
};

function usuario(pendientes: UsuarioSesionDto['documentosPendientes']): UsuarioSesionDto {
  return {
    id: 'u1',
    email: 'ana@correo.com',
    rol: 'orientador',
    universidad: { id: 'un1', slug: 'unsch', nombre: 'UNSCH' },
    nombres: 'Ana',
    debeCambiarPassword: false,
    documentosPendientes: pendientes,
    perfil: null,
    eliminacion: null,
  };
}

function renderizar(u: UsuarioSesionDto) {
  const contexto: ContextoAuth = {
    usuario: u,
    estado: 'autenticado',
    iniciarSesion: vi.fn(),
    cerrarSesion: vi.fn(),
  };
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AuthContext.Provider value={contexto}>
        <MemoryRouter>
          <AceptarDocumentos />
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

describe('AceptarDocumentos', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify(VIGENTES), {
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('si nunca aceptó ninguna versión, le da la bienvenida (no habla de cambios)', async () => {
    renderizar(
      usuario([
        { tipo: 'terminos', version: 2, versionAceptada: null },
        { tipo: 'privacidad', version: 1, versionAceptada: null },
      ]),
    );

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      /antes de empezar, lee y acepta/i,
    );
    expect(screen.queryByText(/actualizamos nuestras reglas/i)).not.toBeInTheDocument();
    expect(await screen.findByLabelText('Acepto los términos de uso')).toBeInTheDocument();
    expect(screen.getByLabelText('Acepto la política de privacidad')).toBeInTheDocument();
    expect(screen.queryByText(/nueva versión/i)).not.toBeInTheDocument();
  });

  it('si ya había aceptado una versión anterior, le avisa que actualizamos las reglas', async () => {
    renderizar(usuario([{ tipo: 'terminos', version: 2, versionAceptada: 1 }]));

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Actualizamos nuestras reglas. Revisemos juntos los cambios.',
    );
    expect(
      await screen.findByLabelText('Acepto la nueva versión de los términos de uso'),
    ).toBeInTheDocument();
  });

  it('con un documento nuevo y otro actualizado, habla de cambios solo en el actualizado', async () => {
    renderizar(
      usuario([
        { tipo: 'terminos', version: 2, versionAceptada: 1 },
        { tipo: 'privacidad', version: 1, versionAceptada: null },
      ]),
    );

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/actualizamos/i);
    expect(
      await screen.findByLabelText('Acepto la nueva versión de los términos de uso'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Acepto la política de privacidad')).toBeInTheDocument();
  });
});
