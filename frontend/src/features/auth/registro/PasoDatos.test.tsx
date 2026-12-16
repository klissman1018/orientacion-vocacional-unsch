import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router';
import { AuthContext, type ContextoAuth } from '../../../app/auth/contexto';
import { anioActualLima } from '../../../shared/validacion/reglas';
import { PasoDatos } from './PasoDatos';
import { RegistroProvider } from './contexto';

const ANIO = anioActualLima();

const VIGENTES = {
  terminos: {
    version: 1,
    titulo: 'Términos',
    contenido: '# Términos',
    publicadoAt: '2026-11-28T00:00:00Z',
  },
  privacidad: {
    version: 1,
    titulo: 'Privacidad',
    contenido: '# Privacidad',
    publicadoAt: '2026-11-28T00:00:00Z',
  },
};

const auth: ContextoAuth = {
  usuario: null,
  estado: 'anonimo',
  iniciarSesion: vi.fn(),
  cerrarSesion: vi.fn(),
};

function respuesta(cuerpo: unknown, status = 200) {
  return new Response(JSON.stringify(cuerpo), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function renderizar() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={auth}>
        <MemoryRouter initialEntries={['/registro/datos']}>
          <RegistroProvider
            inicial={{ rol: 'postulante', email: 'ana@correo.com' }}
            passwordInicial="clave1234"
          >
            <Routes>
              <Route path="/registro/datos" element={<PasoDatos />} />
              <Route path="/registro/menor" element={<p>Pantalla de menor</p>} />
            </Routes>
          </RegistroProvider>
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

describe('PasoDatos', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    sessionStorage.clear();
    fetchMock = vi.fn((url: string) =>
      Promise.resolve(
        url.includes('/documentos-legales/vigentes') ? respuesta(VIGENTES) : respuesta({}, 500),
      ),
    );
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const campoAnio = () => screen.getByLabelText('¿En qué año naciste?');
  const casillaTutor = () => screen.queryByRole('checkbox', { name: /mamá, papá o tutor/i });

  it('la casilla de tutor aparece solo si la edad es de 14 a 17', async () => {
    renderizar();
    await screen.findByRole('checkbox', { name: /términos de uso/i });
    expect(casillaTutor()).toBeNull();

    await userEvent.type(campoAnio(), String(ANIO - 16));
    expect(casillaTutor()).toBeInTheDocument();
    expect(screen.getByLabelText(/correo de tu mamá, papá o tutor/i)).toBeInTheDocument();

    await userEvent.clear(campoAnio());
    await userEvent.type(campoAnio(), String(ANIO - 30));
    expect(casillaTutor()).toBeNull();

    await userEvent.clear(campoAnio());
    await userEvent.type(campoAnio(), String(ANIO - 14));
    expect(casillaTutor()).toBeInTheDocument();
  });

  it('el texto completo de un documento es una región con nombre que se puede enfocar', async () => {
    renderizar();
    await userEvent.click(await screen.findByRole('button', { name: 'Leer los términos de uso' }));
    const region = await screen.findByRole('region', { name: 'Texto completo: Términos' });
    expect(region).toHaveAttribute('tabindex', '0');
  });

  it('las casillas de términos y privacidad empiezan sin marcar', async () => {
    renderizar();
    expect(await screen.findByRole('checkbox', { name: /términos de uso/i })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: /política de privacidad/i })).not.toBeChecked();
  });

  it('con 13 años se navega a /registro/menor sin llamar a la API de registro', async () => {
    renderizar();
    await screen.findByRole('checkbox', { name: /términos de uso/i });

    await userEvent.type(campoAnio(), String(ANIO - 13));
    await userEvent.click(screen.getByRole('button', { name: /crear mi cuenta/i }));

    expect(await screen.findByText('Pantalla de menor')).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/auth/registro'))).toBe(
      false,
    );
    // No se guarda ningún dato de un menor de 14.
    expect(sessionStorage.length).toBe(0);
  });

  it('sin aceptar los documentos no envía y explica qué falta', async () => {
    renderizar();
    await screen.findByRole('checkbox', { name: /términos de uso/i });
    await userEvent.type(campoAnio(), String(ANIO - 20));
    await userEvent.click(screen.getByRole('button', { name: /crear mi cuenta/i }));

    await waitFor(() => expect(screen.getAllByRole('alert').length).toBeGreaterThan(0));
    expect(
      screen.getAllByText(/acepta los términos y la política de privacidad/i).length,
    ).toBeGreaterThan(0);
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/auth/registro'))).toBe(
      false,
    );
  });
});
