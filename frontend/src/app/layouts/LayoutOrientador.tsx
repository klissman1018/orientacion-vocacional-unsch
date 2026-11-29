import { NavLink, Outlet } from 'react-router';
import estilos from './layouts.module.css';

/** Orientador: cabecera con sus secciones (como la de administración) y una columna. */
export function LayoutOrientador() {
  return (
    <div className={estilos.pantalla}>
      <a href="#contenido" className={estilos.saltar}>
        Saltar al contenido
      </a>
      <header className={estilos.cabecera}>
        <div className={estilos.barraCabecera}>
          <span className={estilos.marca}>Orientación</span>
          <nav aria-label="Orientación">
            <ul className={estilos.enlacesCabecera}>
              <li>
                <NavLink to="/orientador" end className={estilos.enlaceCabecera}>
                  Inicio
                </NavLink>
              </li>
              <li>
                <NavLink to="/cuenta" className={estilos.enlaceCabecera}>
                  Mi cuenta
                </NavLink>
              </li>
            </ul>
          </nav>
        </div>
      </header>
      <main id="contenido" tabIndex={-1} className={estilos.contenido}>
        <Outlet />
      </main>
    </div>
  );
}
