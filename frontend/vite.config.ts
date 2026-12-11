import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * En desarrollo y en `vite preview`, /api se reenvía a la API local para que el frontend y la API
 * sean del mismo origen y la cookie SameSite=Strict del refresh funcione (research R-05). Las E2E
 * apuntan a su propia API con `API_PROXY_TARGET`.
 */
const proxyApi = {
  '/api': { target: process.env.API_PROXY_TARGET ?? 'http://localhost:3000', changeOrigin: false },
};

/**
 * Cabeceras del bloque `/*` de `public/_headers` (las que Workers pone en producción: CSP y demás,
 * contracts/borde-cloudflare.md §6). `vite preview` las sirve igual, así las E2E y el humo local
 * prueban la misma CSP. El servidor de desarrollo no, porque el HMR necesita scripts en línea.
 */
export function cabecerasGenerales(texto: string): Record<string, string> {
  const cabeceras: Record<string, string> = {};
  let enGeneral = false;
  for (const linea of texto.split(/\r?\n/)) {
    if (!linea.trim() || linea.trim().startsWith('#')) continue;
    if (!/^\s/.test(linea)) {
      enGeneral = linea.trim() === '/*';
      continue;
    }
    const separador = linea.indexOf(':');
    if (enGeneral && separador > 0) {
      cabeceras[linea.slice(0, separador).trim()] = linea.slice(separador + 1).trim();
    }
  }
  return cabeceras;
}

const cabecerasPreview = cabecerasGenerales(
  readFileSync(new URL('./public/_headers', import.meta.url), 'utf8'),
);

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, strictPort: true, proxy: proxyApi },
  preview: { port: 4173, strictPort: true, proxy: proxyApi, headers: cabecerasPreview },
});
