import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ResultadoTest as Resultado } from './api';
import { ResultadoTest } from './ResultadoTest';

const RESULTADO: Resultado = {
  version: 'riasec-v1',
  codigo: 'SIA',
  empates: [],
  pocoDiferenciado: false,
  puntajes: { R: 10, I: 70, A: 60, S: 95, E: 30, C: 20 },
  carreras: [
    { id: '1', nombre: 'Psicología', codigo: 'SIA' },
    { id: '2', nombre: 'Educación Inicial', codigo: 'SAE' },
  ],
  completadoEn: '2026-12-13T15:00:00Z',
};

function responder(status: number, cuerpo: unknown) {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(
      new Response(JSON.stringify(cuerpo), {
        status,
        headers: {
          'Content-Type': status >= 400 ? 'application/problem+json' : 'application/json',
        },
      }),
    ),
  );
}

function renderizar() {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter>
        <ResultadoTest />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('ResultadoTest', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('muestra el código, las letras, el perfil como tabla, las carreras y el aviso', async () => {
    responder(200, RESULTADO);
    renderizar();

    expect(await screen.findByLabelText('SIA: Social, Investigador y Artístico')).toBeVisible();
    expect(screen.getByText(/S · Social/)).toBeInTheDocument();

    const tabla = screen.getByRole('table', { name: 'Tus intereses, de 0 a 100' });
    const filas = within(tabla).getAllByRole('row');
    expect(filas).toHaveLength(7); // cabecera + 6 dimensiones
    expect(within(tabla).getByRole('rowheader', { name: /Social/ })).toBeInTheDocument();
    expect(within(tabla).getByRole('cell', { name: '95' })).toBeInTheDocument();

    expect(screen.getByText('Psicología')).toBeInTheDocument();
    expect(screen.getByText('Educación Inicial')).toBeInTheDocument();
    expect(screen.getByText(/orientativo, no es un diagnóstico/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Repetir el test' })).toHaveAttribute('href', '/test');
  });

  it('informa los empates', async () => {
    responder(200, { ...RESULTADO, codigo: 'SIA', empates: ['I', 'A'] });
    renderizar();
    expect(await screen.findByText(/mismo puntaje en Investigador y Artístico/)).toBeVisible();
  });

  it('con un perfil poco diferenciado no sugiere carreras y lo explica', async () => {
    responder(200, { ...RESULTADO, pocoDiferenciado: true, carreras: [] });
    renderizar();
    expect(await screen.findByText(/intereses están muy parejos/)).toBeVisible();
    expect(screen.queryByText('Psicología')).not.toBeInTheDocument();
  });

  it('sin resultado invita a hacer el test', async () => {
    responder(404, { code: 'sin_resultado', status: 404, title: 'Sin resultado' });
    renderizar();
    expect(await screen.findByText('Todavía no hiciste el test vocacional.')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Hacer el test' })).toHaveAttribute('href', '/test');
  });
});
