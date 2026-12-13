import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CLAVE_ALMACEN } from './respuestas';
import { TestVocacional } from './TestVocacional';

const CUESTIONARIO = {
  version: 'riasec-v1',
  escala: [
    { valor: 1, texto: 'No me gusta nada' },
    { valor: 2, texto: 'No me gusta' },
    { valor: 3, texto: 'Me da igual' },
    { valor: 4, texto: 'Me gusta' },
    { valor: 5, texto: 'Me encanta' },
  ],
  items: Array.from({ length: 42 }, (_, i) => ({ id: i + 1, texto: `Actividad ${i + 1}` })),
};

const RESULTADO = {
  version: 'riasec-v1',
  codigo: 'RIA',
  empates: [],
  pocoDiferenciado: false,
  puntajes: { R: 75, I: 75, A: 75, S: 75, E: 75, C: 75 },
  carreras: [],
  completadoEn: '2026-12-13T15:00:00Z',
};

const json = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

let fetchMock: ReturnType<typeof vi.fn>;

function renderizar() {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter initialEntries={['/test']}>
        <Routes>
          <Route path="/test" element={<TestVocacional />} />
          <Route path="/test/resultado" element={<p>Pantalla de resultado</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

/** Responde las 6 actividades de la página actual con "Me gusta". */
async function responderPagina(usuario: ReturnType<typeof userEvent.setup>) {
  for (const opcion of screen.getAllByRole('radio', { name: 'Me gusta' })) {
    await usuario.click(opcion);
  }
}

describe('TestVocacional', () => {
  beforeEach(() => {
    window.scrollTo = vi.fn();
    fetchMock = vi.fn((_url: string, init?: RequestInit) =>
      Promise.resolve(init?.method === 'POST' ? json(RESULTADO, 201) : json(CUESTIONARIO)),
    );
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    sessionStorage.clear();
  });

  it('muestra la introducción con el aviso orientativo y lo que se guarda', async () => {
    renderizar();
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(
      'Descubramos qué te gusta hacer',
    );
    expect(screen.getByText(/orientativo, no es un diagnóstico/)).toBeInTheDocument();
    expect(screen.getByText(/Solo tú los ves/)).toBeInTheDocument();
  });

  it('no deja avanzar con actividades sin responder', async () => {
    const usuario = userEvent.setup();
    renderizar();
    await usuario.click(await screen.findByRole('button', { name: 'Empezar el test' }));

    expect(screen.getByRole('progressbar', { name: 'Avance del test' })).toHaveAttribute(
      'aria-valuetext',
      'Paso 1 de 7',
    );
    expect(screen.getAllByRole('group')).toHaveLength(6);

    await usuario.click(screen.getAllByRole('radio', { name: 'Me encanta' })[0]!);
    await usuario.click(screen.getByRole('button', { name: 'Siguiente' }));
    expect(screen.getByText('Te faltan responder 5 actividades de esta página.')).toBeVisible();
    expect(screen.getAllByText('Elige una opción para seguir.')).toHaveLength(5);
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuetext', 'Paso 1 de 7');
  });

  it('guarda el avance en sessionStorage y permite continuar', async () => {
    const usuario = userEvent.setup();
    renderizar();
    await usuario.click(await screen.findByRole('button', { name: 'Empezar el test' }));
    await responderPagina(usuario);

    const guardado = JSON.parse(sessionStorage.getItem(CLAVE_ALMACEN)!) as {
      respuestas: (number | null)[];
    };
    expect(guardado.respuestas.slice(0, 6)).toEqual([4, 4, 4, 4, 4, 4]);
    expect(guardado.respuestas[6]).toBeNull();
  });

  it('retoma lo guardado al volver a la pantalla', async () => {
    sessionStorage.setItem(
      CLAVE_ALMACEN,
      JSON.stringify({
        version: 'riasec-v1',
        respuestas: [...Array(12).fill(3), ...Array(30).fill(null)],
      }),
    );
    const usuario = userEvent.setup();
    renderizar();
    await usuario.click(await screen.findByRole('button', { name: 'Continuar (12 de 42)' }));
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuetext', 'Paso 3 de 7');
  });

  it('responde las 7 páginas, envía las 42 respuestas juntas y borra el navegador', async () => {
    const usuario = userEvent.setup();
    renderizar();
    await usuario.click(await screen.findByRole('button', { name: 'Empezar el test' }));
    for (let pagina = 1; pagina <= 7; pagina++) {
      await responderPagina(usuario);
      await usuario.click(
        screen.getByRole('button', { name: pagina < 7 ? 'Siguiente' : 'Ver mi resultado' }),
      );
    }

    expect(await screen.findByText('Pantalla de resultado')).toBeVisible();
    const envios = fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST');
    expect(envios).toHaveLength(1);
    expect(JSON.parse(envios[0]![1].body as string)).toEqual({
      version: 'riasec-v1',
      respuestas: Array(42).fill(4),
    });
    expect(sessionStorage.getItem(CLAVE_ALMACEN)).toBeNull();
  });
});
