import { useEffect } from 'react';
import { Link, Outlet, useLocation } from 'react-router';
import { BarraPasos } from '../../../shared/ui/BarraPasos';
import { RegistroProvider } from './contexto';
import estilos from './registro.module.css';

const PASOS: Record<string, { numero: number; volver: string }> = {
  '/registro/rol': { numero: 1, volver: '/' },
  '/registro/cuenta': { numero: 2, volver: '/registro/rol' },
  '/registro/datos': { numero: 3, volver: '/registro/cuenta' },
};

/**
 * Los 3 pasos del registro: cabecera con "Volver" y la barra de avance. Al cambiar de paso, el
 * foco va al `<h1>` para que los lectores de pantalla anuncien la nueva pantalla.
 */
export function RegistroLayout() {
  const { pathname } = useLocation();
  const paso = PASOS[pathname] ?? PASOS['/registro/rol'];

  useEffect(() => {
    const titulo = document.querySelector<HTMLElement>('main h1');
    if (!titulo) return;
    titulo.setAttribute('tabindex', '-1');
    titulo.focus({ preventScroll: true });
  }, [pathname]);

  return (
    <RegistroProvider>
      <div className={estilos.registro}>
        <div className={estilos.cabecera}>
          <Link to={paso.volver} className={estilos.volver} aria-label="Volver al paso anterior">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </Link>
          <div className={estilos.barra}>
            <BarraPasos paso={paso.numero} total={3} />
          </div>
        </div>
        <Outlet />
      </div>
    </RegistroProvider>
  );
}
