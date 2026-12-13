import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext, type ContextoAuth } from '../../app/auth/contexto';
import type { SesionDto, UsuarioSesionDto } from '../../shared/http/tipos';
import { CancelarEliminacion } from './CancelarEliminacion';

const PENDIENTE: UsuarioSesionDto = {
  id: 'u1',
  email: 'ana@correo.com',
  rol: 'estudiante',
  universidad: { id: 'un1', slug: 'unsch', nombre: 'UNSCH' },
  nombres: 'Ana',
  debeCambiarPassword: false,
  requiereTutor: false,
  documentosPendientes: [],
  perfil: { porcentaje: 50, faltantes: [] },
  eliminacion: { fechaAnonimizacion: '2026-12-06T15:00:00.000Z' },
};

const SESION_NORMAL: SesionDto = {
  accessToken: 'token-normal',
  expiraEn: 900,
  usuario: { ...PENDIENTE, eliminacion: null },
};

function respuesta(cuerpo: unknown, status = 200) {
  return new Response(JSON.stringify(cuerpo), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function renderizar(usuario: UsuarioSesionDto = PENDIENTE) {
  const contexto: ContextoAuth = {
    usuario,
    estado: 'autenticado',
    iniciarSesion: vi.fn(),
    cerrarSesion: vi.fn().mockResolvedValue(undefined),
  };
  const queryClient = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={contexto}>
        <MemoryRouter initialEntries={['/cancelar-eliminacion']}>
          <Routes>
            <Route path="/cancelar-eliminacion" element={<CancelarEliminacion />} />
            <Route path="/inicio" element={<p>Pantalla de inicio</p>} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
  return contexto;
}

describe('CancelarEliminacion', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('muestra la fecha de eliminación, CANCELAR LA ELIMINACIÓN y "Salir"', () => {
    renderizar();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Tu cuenta se eliminará el 6 de diciembre de 2026.',
    );
    expect(screen.getByRole('button', { name: /cancelar la eliminación/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^salir$/i })).toBeInTheDocument();
  });

  it('al cancelar, guarda la sesión normal y lleva al inicio de su rol', async () => {
    fetchMock.mockResolvedValue(respuesta(SESION_NORMAL));
    const contexto = renderizar();
    await userEvent.setup().click(screen.getByRole('button', { name: /cancelar la eliminación/i }));

    expect(await screen.findByText('Pantalla de inicio')).toBeInTheDocument();
    const [url, opciones] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/cuenta\/eliminacion\/cancelar$/);
    expect(opciones.method).toBe('POST');
    expect(contexto.iniciarSesion).toHaveBeenCalledWith(SESION_NORMAL);
  });

  it('"Salir" cierra la sesión sin cancelar', async () => {
    const contexto = renderizar();
    await userEvent.setup().click(screen.getByRole('button', { name: /^salir$/i }));
    expect(contexto.cerrarSesion).toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('si ya no estaba pendiente, lo explica', async () => {
    fetchMock.mockResolvedValue(
      respuesta({ code: 'eliminacion_no_pendiente', status: 409, title: 'x' }, 409),
    );
    renderizar();
    await userEvent.setup().click(screen.getByRole('button', { name: /cancelar la eliminación/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Tu cuenta ya no tiene una eliminación pendiente.',
    );
  });

  it('una cuenta sin eliminación pendiente va directo a su inicio', () => {
    renderizar({ ...PENDIENTE, eliminacion: null });
    expect(screen.getByText('Pantalla de inicio')).toBeInTheDocument();
  });
});
