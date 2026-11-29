import { NavLink, Outlet } from 'react-router';
import estilos from './layouts.module.css';

/** Administración: cabecera con sus secciones y un área más ancha para la tabla de usuarios. */
export function LayoutAdmin() {
  return (
    <div className={estilos.pantalla}>
      <a href="#contenido" className={estilos.saltar}>
        Saltar al contenido
      </a>
      <header className={estilos.cabecera}>
        <div className={estilos.barraCabecera}>
          <span className={estilos.marca}>Administración</span>
          <nav aria-label="Administración">
            <ul className={estilos.enlacesCabecera}>
              <li>
                <NavLink to="/admin/usuarios" className={estilos.enlaceCabecera}>
                  Usuarios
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
      <main
        id="contenido"
        tabIndex={-1}
        className={`${estilos.contenido} ${estilos.contenidoAdmin}`}
      >
        <Outlet />
      </main>
    </div>
  );
}
