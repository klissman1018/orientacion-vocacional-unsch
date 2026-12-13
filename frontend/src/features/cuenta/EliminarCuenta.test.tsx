import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext, type ContextoAuth } from '../../app/auth/contexto';
import type { UsuarioSesionDto } from '../../shared/http/tipos';
import * as token from '../../shared/http/token';
import { EliminarCuenta } from './EliminarCuenta';

const USUARIO: UsuarioSesionDto = {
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
};

function respuesta(cuerpo: unknown, status = 200) {
  return new Response(JSON.stringify(cuerpo), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  });
}

function renderizar() {
  const contexto: ContextoAuth = {
    usuario: USUARIO,
    estado: 'autenticado',
    iniciarSesion: vi.fn(),
    cerrarSesion: vi.fn().mockResolvedValue(undefined),
  };
  const queryClient = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={contexto}>
        <MemoryRouter initialEntries={['/cuenta/eliminar']}>
          <Routes>
            <Route path="/cuenta/eliminar" element={<EliminarCuenta />} />
            <Route path="/cuenta" element={<p>Pantalla de mi cuenta</p>} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
  return contexto;
}

async function pedirEliminacion(password: string, usuario = userEvent.setup()) {
  await usuario.type(screen.getByLabelText('Tu contraseña'), password);
  await usuario.click(screen.getByRole('button', { name: /^eliminar mi cuenta$/i }));
  return usuario;
}

const dialogo = () => screen.getByRole('dialog');

describe('EliminarCuenta', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    token.guardar('token-de-ana');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    token.limpiar();
  });

  it('explica qué se borra, qué se conserva y el plazo de 7 días para arrepentirse', () => {
    renderizar();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/eliminar mi cuenta/i);
    expect(screen.getByText(/tus nombres, apellidos y año de nacimiento/i)).toBeInTheDocument();
    expect(screen.getByText(/la constancia de que aceptaste/i)).toBeInTheDocument();
    expect(screen.getByText(/sin ningún dato tuyo/i)).toBeInTheDocument();
    expect(screen.getByText(/tienes 7 días para arrepentirte/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /volver a mi cuenta/i })).toHaveAttribute(
      'href',
      '/cuenta',
    );
  });

  it('sin contraseña no abre la confirmación ni llama a la API', async () => {
    renderizar();
    const usuario = userEvent.setup();
    await usuario.click(screen.getByRole('button', { name: /^eliminar mi cuenta$/i }));

    expect(await screen.findByText('Escribe tu contraseña.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('pide confirmar; "No, conservar mi cuenta" cierra sin eliminar', async () => {
    renderizar();
    const usuario = await pedirEliminacion('clave1234');

    expect(within(dialogo()).getByText(/¿seguro que quieres eliminar tu cuenta\?/i)).toBeVisible();
    await usuario.click(
      within(dialogo()).getByRole('button', { name: /no, conservar mi cuenta/i }),
    );

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('al confirmar: envía la contraseña, cierra la sesión local y se despide con la fecha', async () => {
    fetchMock.mockResolvedValue(respuesta({ fechaAnonimizacion: '2026-12-06T15:00:00.000Z' }, 202));
    const contexto = renderizar();
    const usuario = await pedirEliminacion('clave1234');
    await usuario.click(within(dialogo()).getByRole('button', { name: /sí, eliminar mi cuenta/i }));

    expect(
      await screen.findByRole('heading', { level: 1, name: /6 de diciembre de 2026/i }),
    ).toBeInTheDocument();
    const [url, opciones] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/cuenta\/eliminacion$/);
    expect(opciones.method).toBe('POST');
    expect(JSON.parse(opciones.body as string)).toEqual({ password: 'clave1234' });

    // La sesión local ya no sirve: el access token se borró de la memoria.
    expect(token.obtener()).toBeNull();
    expect(screen.getByText(/ingresa antes de esa fecha/i)).toBeInTheDocument();

    await usuario.click(screen.getByRole('button', { name: /ir al inicio/i }));
    expect(contexto.cerrarSesion).toHaveBeenCalledWith({ soloLocal: true, destino: '/' });
  });

  it('con la contraseña incorrecta marca el campo y cierra la confirmación', async () => {
    fetchMock.mockResolvedValue(
      respuesta({ code: 'password_actual_incorrecta', status: 422, title: 'x' }, 422),
    );
    renderizar();
    const usuario = await pedirEliminacion('noesesta1');
    await usuario.click(within(dialogo()).getByRole('button', { name: /sí, eliminar mi cuenta/i }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const campo = screen.getByLabelText('Tu contraseña');
    expect(campo).toHaveAccessibleDescription(/la contraseña actual no es correcta/i);
    expect(campo).toHaveFocus();
    expect(token.obtener()).toBe('token-de-ana');
  });

  it('el último administrador ve por qué no puede eliminar su cuenta', async () => {
    fetchMock.mockResolvedValue(
      respuesta({ code: 'ultimo_administrador', status: 409, title: 'x' }, 409),
    );
    renderizar();
    const usuario = await pedirEliminacion('clave1234');
    await usuario.click(within(dialogo()).getByRole('button', { name: /sí, eliminar mi cuenta/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'La universidad necesita al menos un administrador activo.',
    );
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/eliminar mi cuenta/i);
  });
});
