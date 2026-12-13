import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext, type ContextoAuth } from '../../app/auth/contexto';
import type { SesionDto } from '../../shared/http/tipos';
import { Ingresar } from './Ingresar';

const SESION: SesionDto = {
  accessToken: 'token',
  expiraEn: 900,
  usuario: {
    id: 'u1',
    email: 'ana@correo.com',
    rol: 'postulante',
    universidad: { id: 'unsch', slug: 'unsch', nombre: 'UNSCH' },
    nombres: null,
    debeCambiarPassword: false,
    requiereTutor: false,
    documentosPendientes: [],
    perfil: { porcentaje: 0, faltantes: [] },
    eliminacion: null,
  },
};

function respuesta(cuerpo: unknown, status = 200, cabeceras: Record<string, string> = {}) {
  return new Response(JSON.stringify(cuerpo), {
    status,
    headers: { 'Content-Type': 'application/json', ...cabeceras },
  });
}

function renderizar(ruta = '/ingresar', auth: Partial<ContextoAuth> = {}) {
  const contexto: ContextoAuth = {
    usuario: null,
    estado: 'anonimo',
    iniciarSesion: vi.fn(),
    cerrarSesion: vi.fn(),
    ...auth,
  };
  const queryClient = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={contexto}>
        <MemoryRouter initialEntries={[ruta]}>
          <Routes>
            <Route path="/ingresar" element={<Ingresar />} />
            <Route path="/inicio" element={<p>Pantalla de inicio</p>} />
            <Route path="/perfil" element={<p>Pantalla de perfil</p>} />
            <Route path="/admin/usuarios" element={<p>Pantalla de administración</p>} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
  return contexto;
}

async function enviar(
  email = 'ana@correo.com',
  password = 'clave1234',
  usuario: ReturnType<typeof userEvent.setup> = userEvent.setup(),
) {
  await usuario.type(screen.getByLabelText('Correo'), email);
  await usuario.type(screen.getByLabelText('Contraseña'), password);
  await usuario.click(screen.getByRole('button', { name: /^ingresar$/i }));
}

describe('Ingresar', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('con credenciales correctas inicia la sesión y va al inicio de su rol', async () => {
    fetchMock.mockResolvedValue(respuesta(SESION));
    const auth = renderizar();
    await enviar('  Ana@Correo.com ');

    expect(await screen.findByText('Pantalla de inicio')).toBeInTheDocument();
    expect(auth.iniciarSesion).toHaveBeenCalledWith(SESION);
    const [url, opciones] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain('/auth/login');
    expect(JSON.parse(String(opciones.body))).toEqual({
      email: 'ana@correo.com',
      password: 'clave1234',
    });
  });

  it('vuelve a la ruta interna pedida en ?volver=', async () => {
    fetchMock.mockResolvedValue(respuesta(SESION));
    renderizar('/ingresar?volver=%2Fperfil');
    await enviar();
    expect(await screen.findByText('Pantalla de perfil')).toBeInTheDocument();
  });

  it('ignora un ?volver= externo', async () => {
    fetchMock.mockResolvedValue(respuesta(SESION));
    renderizar('/ingresar?volver=%2F%2Fatacante.example');
    await enviar();
    expect(await screen.findByText('Pantalla de inicio')).toBeInTheDocument();
  });

  it('credenciales incorrectas → mensaje genérico, sin decir qué falló', async () => {
    fetchMock.mockResolvedValue(respuesta({ code: 'credenciales_invalidas', status: 401 }, 401));
    renderizar();
    await enviar();

    const alerta = await screen.findByRole('alert');
    expect(alerta).toHaveTextContent('El correo o la contraseña no coinciden');
    expect(alerta).not.toHaveTextContent(/no existe|incorrecta/i);
  });

  it('bloqueo → aviso con cuenta regresiva desde Retry-After y botón deshabilitado', async () => {
    fetchMock.mockResolvedValue(
      respuesta({ code: 'cuenta_bloqueada_temporalmente', status: 429 }, 429, {
        'Retry-After': '125',
      }),
    );
    // Relojes falsos desde el inicio, para que la cuenta regresiva use el mismo reloj.
    vi.useFakeTimers({ shouldAdvanceTime: true });
    renderizar();
    await enviar(undefined, undefined, userEvent.setup({ advanceTimers: vi.advanceTimersByTime }));

    const aviso = await screen.findByRole('status', { name: /podrás intentarlo/i });
    expect(aviso).toHaveTextContent('2:05');
    const boton = screen.getByRole('button', { name: /espera para volver a intentar/i });
    expect(boton).toBeDisabled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(aviso).toHaveTextContent('2:00');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(120_000);
    });
    expect(screen.queryByRole('status', { name: /podrás intentarlo/i })).toBeNull();
    expect(screen.getByRole('button', { name: /^ingresar$/i })).toBeEnabled();
  });

  it('cuenta suspendida → aviso de suspensión', async () => {
    fetchMock.mockResolvedValue(respuesta({ code: 'cuenta_suspendida', status: 403 }, 403));
    renderizar();
    await enviar();
    expect(await screen.findByRole('alert')).toHaveTextContent('Tu cuenta está suspendida');
  });

  it('con ?motivo=sesion explica que la sesión terminó', () => {
    renderizar('/ingresar?motivo=sesion');
    expect(screen.getByText('Tu sesión terminó. Ingresa de nuevo.')).toBeInTheDocument();
  });

  it('valida el correo antes de llamar a la API', async () => {
    renderizar();
    await enviar('no-es-correo', 'algo');
    expect(await screen.findByText(/escribe un correo válido/i)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('con sesión iniciada, redirige al inicio de su rol', async () => {
    renderizar('/ingresar', {
      estado: 'autenticado',
      usuario: { ...SESION.usuario, rol: 'administrador', perfil: null },
    });
    expect(await screen.findByText('Pantalla de administración')).toBeInTheDocument();
  });
});
