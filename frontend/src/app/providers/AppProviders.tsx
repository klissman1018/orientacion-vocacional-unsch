import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { ErrorApi } from '../../shared/http/problema';

const REINTENTOS_MAXIMOS = 2;

/** Solo se reintenta lo transitorio (red o 5xx); un 4xx no cambia por insistir (R-17). */
export function debeReintentar(fallos: number, error: unknown): boolean {
  return fallos < REINTENTOS_MAXIMOS && error instanceof ErrorApi && error.esTransitorio;
}

export function crearQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: debeReintentar,
        staleTime: 30_000,
        // En el celular, volver a la pestaña no debe gastar datos recargando todo.
        refetchOnWindowFocus: false,
      },
      mutations: { retry: false },
    },
  });
}

export function AppProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(crearQueryClient);
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
