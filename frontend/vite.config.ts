import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * En desarrollo y en `vite preview`, /api se reenvía a la API local para que el frontend y la API
 * sean del mismo origen y la cookie SameSite=Strict del refresh funcione (research R-05).
 */
const proxyApi = {
  '/api': { target: 'http://localhost:3000', changeOrigin: false },
};

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, strictPort: true, proxy: proxyApi },
  preview: { port: 4173, strictPort: true, proxy: proxyApi },
});
