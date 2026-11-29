import { Outlet } from 'react-router';
import estilos from './layouts.module.css';

/** Pantallas sin sesión (bienvenida, registro, ingreso, documentos legales y 404). */
export function LayoutPublico() {
  return (
    <div className={estilos.pantalla}>
      <main id="contenido" className={estilos.contenido}>
        <Outlet />
      </main>
    </div>
  );
}
