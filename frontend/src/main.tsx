import './shared/ui/global.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router/dom';
import { AppProviders } from './app/providers/AppProviders';
import { registrarRecargaPorChunk } from './app/recarga-chunk';
import { crearRouter } from './app/router';

// Una pestaña de la versión anterior recarga una vez si su chunk ya no existe (R-16).
registrarRecargaPorChunk();

const raiz = document.getElementById('root');
if (!raiz) throw new Error('Falta el elemento #root en index.html.');

const router = crearRouter();

createRoot(raiz).render(
  <StrictMode>
    <AppProviders>
      <RouterProvider router={router} />
    </AppProviders>
  </StrictMode>,
);
