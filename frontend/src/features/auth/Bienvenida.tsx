import { Link } from 'react-router';
import { EnlaceBoton } from '../../shared/ui/boton/EnlaceBoton';
import { BurbujaWari } from '../../shared/ui/wari/BurbujaWari';
import estilos from './bienvenida.module.css';

/** Anticipo de la ruta (nodos de DESIGN.md §5): decorativo, el texto lo dice todo. */
function MiniRuta() {
  return (
    <svg className={estilos.ruta} viewBox="0 0 220 56" aria-hidden="true">
      <path className={estilos.camino} d="M28 30 C70 6 92 54 110 30 S168 8 192 30" />
      <circle className={estilos.nodoHecho} cx="28" cy="30" r="14" />
      <path className={estilos.marca} d="M21.5 30.5l4.5 4.5 8-9" />
      <circle className={estilos.nodoAhora} cx="110" cy="30" r="17" />
      <path className={estilos.play} d="M105 22.5v15l12-7.5z" />
      <circle className={estilos.nodoLuego} cx="192" cy="30" r="14" />
      <circle className={estilos.punto} cx="192" cy="30" r="3.5" />
    </svg>
  );
}

/** `/`: Wari da la bienvenida y lleva a crear la cuenta o a ingresar (FR-035). */
export function Bienvenida() {
  return (
    <div className={estilos.bienvenida}>
      <div className={estilos.presentacion}>
        <BurbujaWari tamanoWari={84}>¡Hola! Soy Wari. Descubramos juntos tu camino.</BurbujaWari>
        <MiniRuta />
        <h1 className={estilos.titulo}>De lo que te apasiona a tu carrera, paso a paso.</h1>
        <p className={estilos.lema}>
          Orientación vocacional de la Universidad Nacional de San Cristóbal de Huamanga.
        </p>
      </div>

      <div className={estilos.acciones}>
        <EnlaceBoton to="/registro/rol" variante="primario">
          Crear mi cuenta
        </EnlaceBoton>
        <EnlaceBoton to="/ingresar">Ya tengo cuenta</EnlaceBoton>
        <p className={estilos.legal}>
          Al crear tu cuenta aceptarás los <Link to="/legal/terminos">términos de uso</Link> y la{' '}
          <Link to="/legal/privacidad">política de privacidad</Link>.
        </p>
      </div>
    </div>
  );
}
