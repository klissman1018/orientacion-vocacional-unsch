import type { ReactNode } from 'react';
import { NavLink, Outlet } from 'react-router';
import estilos from './layouts.module.css';

const ICONOS: Record<'inicio' | 'perfil' | 'cuenta', ReactNode> = {
  inicio: (
    <>
      <path d="M4 11.5 12 5l8 6.5" />
      <path d="M6.5 10v9h11v-9" />
      <path d="M10 19v-5h4v5" />
    </>
  ),
  perfil: (
    <>
      <rect x="3.5" y="5" width="17" height="14" rx="3" />
      <circle cx="9" cy="11" r="2.2" />
      <path d="M5.8 16c.6-1.6 1.8-2.4 3.2-2.4s2.6.8 3.2 2.4M14.5 10h3M14.5 13.5h3" />
    </>
  ),
  cuenta: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="10" r="3" />
      <path d="M6.8 18c1.1-2 3-3 5.2-3s4.1 1 5.2 3" />
    </>
  ),
};

const DESTINOS = [
  { a: '/inicio', texto: 'Inicio', icono: ICONOS.inicio },
  { a: '/perfil', texto: 'Perfil', icono: ICONOS.perfil },
  { a: '/cuenta', texto: 'Cuenta', icono: ICONOS.cuenta },
] as const;

/**
 * Postulante y estudiante: navegación con Inicio, Perfil y Cuenta. En el celular va fija abajo,
 * al alcance del pulgar; en computadora (≥ 821 px) es una cabecera arriba con el nombre del sitio.
 */
export function LayoutUsuario() {
  return (
    <div className={estilos.pantalla}>
      <a href="#contenido" className={estilos.saltar}>
        Saltar al contenido
      </a>
      <header className={estilos.cabeceraUsuario}>
        <div className={estilos.barraUsuario}>
          <span className={estilos.marcaUsuario}>Orientación vocacional UNSCH</span>
          <nav className={estilos.navegacion} aria-label="Principal">
            <ul className={estilos.listaNavegacion}>
              {DESTINOS.map(({ a, texto, icono }) => (
                <li key={a}>
                  <NavLink to={a} className={estilos.itemNavegacion}>
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      {icono}
                    </svg>
                    {texto}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </header>
      <main
        id="contenido"
        tabIndex={-1}
        className={`${estilos.contenido} ${estilos.conNavegacion}`}
      >
        <Outlet />
      </main>
    </div>
  );
}
