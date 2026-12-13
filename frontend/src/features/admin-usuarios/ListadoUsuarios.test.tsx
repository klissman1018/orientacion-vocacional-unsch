import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext, type ContextoAuth } from '../../app/auth/contexto';
import type { UsuarioAdmin } from './api';
import { ListadoUsuarios } from './ListadoUsuarios';

function usuario(i: number, cambios: Partial<UsuarioAdmin> = {}): UsuarioAdmin {
  return {
    id: `0192f6a0-0000-7000-8000-${String(i).padStart(12, '0')}`,
    email: `persona${i}@correo.com`,
    nombres: `Persona ${i}`,
    apellidos: 'Quispe',
    rol: 'postulante',
    estado: 'activa',
    createdAt: '2026-11-29T10:00:00Z',
    ultimoAcceso: null,
    ...cambios,
  };
}

const pagina = (n: number, total = 45) => ({
  items: Array.from({ length: Math.min(20, total - (n - 1) * 20) }, (_v, i) =>
    usuario((n - 1) * 20 + i + 1),
  ),
  pagina: n,
  tamano: 20,
  total,
});

function respuesta(cuerpo: unknown, status = 200) {
  return new Response(JSON.stringify(cuerpo), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const auth: ContextoAuth = {
  usuario: {
    id: 'admin',
    email: 'admin@unsch.edu.pe',
    rol: 'administrador',
    universidad: { id: 'un1', slug: 'unsch', nombre: 'UNSCH' },
    nombres: null,
    debeCambiarPassword: false,
    requiereTutor: false,
    documentosPendientes: [],
    perfil: null,
    eliminacion: null,
  },
  estado: 'autenticado',
  iniciarSesion: vi.fn(),
  cerrarSesion: vi.fn(),
};

function renderizar(ruta = '/admin/usuarios') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={auth}>
        <MemoryRouter initialEntries={[ruta]}>
          <ListadoUsuarios />
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

/** URLs de `GET /admin/usuarios` que se pidieron, como `URLSearchParams`. */
const consultas = (fetchMock: ReturnType<typeof vi.fn>) =>
  fetchMock.mock.calls
    .map(([url]) => String(url))
    .filter((url) => url.includes('/admin/usuarios?') || url.endsWith('/admin/usuarios'))
    .map((url) => new URLSearchParams(url.split('?')[1] ?? ''));

describe('ListadoUsuarios', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn((url: string) => {
      const parametros = new URLSearchParams(String(url).split('?')[1] ?? '');
      return Promise.resolve(respuesta(pagina(Number(parametros.get('pagina') ?? 1))));
    });
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('muestra los usuarios de la página con su rol y estado', async () => {
    renderizar();
    expect(await screen.findByText('persona1@correo.com')).toBeInTheDocument();
    expect(screen.getAllByRole('row')).toHaveLength(21); // cabecera + 20
    expect(screen.getByRole('heading', { level: 1, name: 'Usuarios' })).toBeInTheDocument();
  });

  it('la búsqueda espera 300 ms antes de llamar a la API', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const usuarioEvento = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderizar();
    await screen.findByText('persona1@correo.com');
    fetchMock.mockClear();

    await usuarioEvento.type(screen.getByLabelText('Buscar por correo o nombre'), 'rosa');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(250);
    });
    expect(consultas(fetchMock).some((p) => p.get('q') !== null)).toBe(false);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    const conQ = consultas(fetchMock).filter((p) => p.get('q') !== null);
    // Una sola llamada, con el texto completo y desde la primera página.
    expect(conQ.map((p) => p.get('q'))).toEqual(['rosa']);
    expect(conQ[0].get('pagina')).toBe('1');
  });

  it('una sola letra no busca (la API pide al menos 2)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const usuarioEvento = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderizar();
    await screen.findByText('persona1@correo.com');
    fetchMock.mockClear();
    await usuarioEvento.type(screen.getByLabelText('Buscar por correo o nombre'), 'r');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400);
    });
    expect(consultas(fetchMock).some((p) => p.get('q') !== null)).toBe(false);
  });

  it('el Paginador cambia de página', async () => {
    renderizar();
    await screen.findByText('persona1@correo.com');
    const paginacion = screen.getByRole('navigation', { name: /paginación/i });
    expect(within(paginacion).getByText('Página 1 de 3')).toBeInTheDocument();
    expect(within(paginacion).getByRole('button', { name: /página anterior/i })).toBeDisabled();

    await userEvent.click(within(paginacion).getByRole('button', { name: /página siguiente/i }));
    expect(await screen.findByText('persona21@correo.com')).toBeInTheDocument();
    expect(within(paginacion).getByText('Página 2 de 3')).toBeInTheDocument();
    expect(consultas(fetchMock).at(-1)?.get('pagina')).toBe('2');
  });

  it('los filtros se leen de la URL y se envían a la API', async () => {
    renderizar('/admin/usuarios?rol=orientador&estado=suspendida');
    await screen.findByText('persona1@correo.com');
    expect(screen.getByLabelText('Rol')).toHaveValue('orientador');
    expect(screen.getByLabelText('Estado')).toHaveValue('suspendida');
    const ultima = consultas(fetchMock).at(-1)!;
    expect(ultima.get('rol')).toBe('orientador');
    expect(ultima.get('estado')).toBe('suspendida');
  });

  it('sin resultados muestra el estado vacío', async () => {
    fetchMock.mockImplementation(() =>
      Promise.resolve(respuesta({ items: [], pagina: 1, tamano: 20, total: 0 })),
    );
    renderizar('/admin/usuarios?rol=orientador&q=nadie');
    expect(await screen.findByText('No hay usuarios con esos filtros')).toBeInTheDocument();
  });

  it('si falla, muestra el error con "Reintentar" y reintenta', async () => {
    fetchMock.mockImplementationOnce(() => Promise.resolve(respuesta({}, 500)));
    renderizar();
    const reintentar = await screen.findByRole('button', { name: 'Reintentar' });
    await userEvent.click(reintentar);
    expect(await screen.findByText('persona1@correo.com')).toBeInTheDocument();
  });

  it('suspender pide confirmación y muestra el error traducido (último administrador)', async () => {
    fetchMock.mockImplementation((_url: string, opciones?: RequestInit) => {
      if (opciones?.method === 'POST') {
        return Promise.resolve(respuesta({ code: 'ultimo_administrador', status: 409 }, 409));
      }
      return Promise.resolve(
        respuesta({
          items: [usuario(1, { rol: 'administrador', email: 'otro.admin@unsch.edu.pe' })],
          pagina: 1,
          tamano: 20,
          total: 1,
        }),
      );
    });
    renderizar();
    const fila = (await screen.findByText('otro.admin@unsch.edu.pe')).closest('tr')!;
    await userEvent.click(within(fila).getByRole('button', { name: /suspender/i }));

    const dialogo = screen.getByRole('dialog', { name: /suspender/i });
    expect(fetchMock.mock.calls.some(([, o]) => (o as RequestInit)?.method === 'POST')).toBe(false);
    await userEvent.click(within(dialogo).getByRole('button', { name: /sí, suspender/i }));
    expect(await within(dialogo).findByRole('alert')).toHaveTextContent(
      'La universidad necesita al menos un administrador activo.',
    );
  });
});
