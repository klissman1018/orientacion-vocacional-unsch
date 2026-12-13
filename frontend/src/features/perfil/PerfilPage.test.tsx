import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext, type ContextoAuth } from '../../app/auth/contexto';
import type { Rol, UsuarioSesionDto } from '../../shared/http/tipos';
import type { Perfil } from './api';
import { PerfilPage } from './PerfilPage';

const PERFIL_VACIO: Perfil = {
  nombres: null,
  apellidos: null,
  anioNacimiento: 2008,
  colegioProcedencia: null,
  carrera: null,
  ciclo: null,
  preferencias: null,
  avance: {
    porcentaje: 0,
    faltantes: ['nombres', 'apellidos', 'colegioProcedencia', 'preferencias'],
  },
};

const CARRERAS = {
  items: [
    { id: '0192f6a0-0000-7000-8000-000000000101', nombre: 'Agronomía', areaAcademica: 'ciencias' },
    {
      id: '0192f6a0-0000-7000-8000-000000000102',
      nombre: 'Ingeniería de Sistemas',
      areaAcademica: 'ingenierias',
    },
  ],
  pagina: 1,
  tamano: 100,
  total: 2,
};

function usuario(rol: Rol): UsuarioSesionDto {
  return {
    id: 'u1',
    email: 'ana@correo.com',
    rol,
    universidad: { id: 'un1', slug: 'unsch', nombre: 'UNSCH' },
    nombres: null,
    debeCambiarPassword: false,
    requiereTutor: false,
    documentosPendientes: [],
    perfil: { porcentaje: 0, faltantes: [] },
    eliminacion: null,
  };
}

function respuesta(cuerpo: unknown, status = 200) {
  return new Response(JSON.stringify(cuerpo), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function renderizar(rol: Rol) {
  const auth: ContextoAuth = {
    usuario: usuario(rol),
    estado: 'autenticado',
    iniciarSesion: vi.fn(),
    cerrarSesion: vi.fn(),
  };
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={auth}>
        <MemoryRouter initialEntries={['/perfil']}>
          <PerfilPage />
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

describe('PerfilPage', () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  let respuestaPatch: () => Response;

  beforeEach(() => {
    respuestaPatch = () => respuesta(PERFIL_VACIO);
    fetchMock = vi.fn((url: string, opciones?: RequestInit) => {
      if (url.includes('/carreras/opciones')) return Promise.resolve(respuesta(CARRERAS));
      if (url.endsWith('/perfil') && opciones?.method === 'PATCH') {
        return Promise.resolve(respuestaPatch());
      }
      if (url.endsWith('/perfil')) return Promise.resolve(respuesta(PERFIL_VACIO));
      if (url.includes('/auth/sesion')) return Promise.resolve(respuesta(usuario('postulante')));
      return Promise.resolve(respuesta({}, 404));
    });
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('el postulante ve "Tu colegio" y no "Tu carrera"', async () => {
    renderizar('postulante');
    expect(await screen.findByRole('region', { name: 'Tu colegio' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Tu carrera' })).toBeNull();
    expect(screen.getByRole('region', { name: 'Sobre ti' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Preferencias' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /ya ingresé, ahora soy estudiante/i })).toBeVisible();
  });

  it('el estudiante ve "Tu carrera" con el selector de carreras y el ciclo, y no "Tu colegio"', async () => {
    renderizar('estudiante');
    const seccion = await screen.findByRole('region', { name: 'Tu carrera' });
    expect(screen.queryByRole('region', { name: 'Tu colegio' })).toBeNull();
    const selector = within(seccion).getByLabelText('Carrera');
    await waitFor(() =>
      expect(
        within(selector).getByRole('option', { name: 'Ingeniería de Sistemas' }),
      ).toBeVisible(),
    );
    expect(within(seccion).getByLabelText('Ciclo')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /ahora soy estudiante/i })).toBeNull();
  });

  it('muestra el avance y lo que falta', async () => {
    renderizar('postulante');
    const barra = await screen.findByRole('progressbar', { name: /avance de tu perfil/i });
    expect(barra).toHaveAttribute('aria-valuenow', '0');
    // Cada pendiente lleva a la sección donde se completa.
    expect(screen.getByRole('link', { name: 'Tu colegio' })).toHaveAttribute('href', '#tu-colegio');
    expect(screen.getByRole('link', { name: 'Tus nombres' })).toHaveAttribute('href', '#sobre-ti');
  });

  it('un 422 de un campo se muestra junto al campo sin borrar lo demás que se escribió', async () => {
    respuestaPatch = () =>
      respuesta(
        {
          code: 'validacion',
          status: 422,
          errors: [{ campo: 'nombres', mensaje: 'Escribe tu nombre solo con letras.' }],
        },
        422,
      );
    renderizar('postulante');
    const sobreTi = await screen.findByRole('region', { name: 'Sobre ti' });
    const colegio = screen.getByRole('region', { name: 'Tu colegio' });

    await userEvent.type(within(colegio).getByLabelText('Nombre de tu colegio'), 'IE Mariscal');
    await userEvent.type(within(sobreTi).getByLabelText('Nombres'), 'Ana');
    await userEvent.type(within(sobreTi).getByLabelText('Apellidos'), 'Quispe');
    await userEvent.click(within(sobreTi).getByRole('button', { name: 'Guardar' }));

    const nombres = within(sobreTi).getByLabelText('Nombres');
    await waitFor(() => expect(nombres).toHaveAttribute('aria-invalid', 'true'));
    expect(nombres).toHaveAccessibleDescription(/escribe tu nombre solo con letras/i);
    expect(nombres).toHaveValue('Ana');
    expect(within(sobreTi).getByLabelText('Apellidos')).toHaveValue('Quispe');
    // Lo escrito en otra sección tampoco se pierde.
    expect(within(colegio).getByLabelText('Nombre de tu colegio')).toHaveValue('IE Mariscal');
  });

  it('cada sección envía solo sus campos; un campo vacío se envía como null (borrar)', async () => {
    renderizar('postulante');
    const sobreTi = await screen.findByRole('region', { name: 'Sobre ti' });
    await userEvent.type(within(sobreTi).getByLabelText('Nombres'), ' Klissman ');
    await userEvent.click(within(sobreTi).getByRole('button', { name: 'Guardar' }));

    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([, o]) => (o as RequestInit)?.method === 'PATCH')).toBe(
        true,
      ),
    );
    const [, opciones] = fetchMock.mock.calls.find(
      ([, o]) => (o as RequestInit)?.method === 'PATCH',
    ) as [string, RequestInit];
    expect(JSON.parse(String(opciones.body))).toEqual({ nombres: 'Klissman', apellidos: null });
    expect(await within(sobreTi).findByText('Guardado')).toBeInTheDocument();
  });

  it('valida antes de enviar: un ciclo fuera de 1 a 12 no llama a la API', async () => {
    renderizar('estudiante');
    const seccion = await screen.findByRole('region', { name: 'Tu carrera' });
    await userEvent.type(within(seccion).getByLabelText('Ciclo'), '15');
    await userEvent.click(within(seccion).getByRole('button', { name: 'Guardar' }));
    expect(await within(seccion).findByText('El ciclo va del 1 al 12.')).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([, o]) => (o as RequestInit)?.method === 'PATCH')).toBe(
      false,
    );
  });

  it('si el perfil no carga, muestra el error con Reintentar', async () => {
    fetchMock.mockImplementation((url: string) =>
      Promise.resolve(
        url.includes('/carreras/opciones') ? respuesta(CARRERAS) : respuesta({}, 500),
      ),
    );
    renderizar('postulante');
    expect(await screen.findByRole('button', { name: 'Reintentar' })).toBeInTheDocument();
  });
});
