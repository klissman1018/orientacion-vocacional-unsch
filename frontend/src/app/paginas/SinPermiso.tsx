import { useContext } from 'react';
import { EnlaceBoton } from '../../shared/ui/boton/EnlaceBoton';
import { BurbujaWari } from '../../shared/ui/wari/BurbujaWari';
import { AuthContext } from '../auth/contexto';
import { inicioPorRol, RUTAS } from '../auth/redirecciones';
import estilos from './paginas.module.css';

/** `/sin-permiso` (403, US3-AS1): mensaje amable y un camino al inicio de su rol. */
export function SinPermiso() {
  const usuario = useContext(AuthContext)?.usuario;
  const inicio = usuario ? inicioPorRol(usuario.rol) : RUTAS.bienvenida;

  return (
    <div className={estilos.pagina} data-pantalla-completa>
      <div className={estilos.columna}>
        <BurbujaWari sinBurbuja tamanoWari={72} className={estilos.wari}>
          Esta parte es para otro tipo de cuenta. Te llevo a la tuya.
        </BurbujaWari>
        <div className={estilos.textos}>
          <h1>No tienes permiso para ver esta página.</h1>
          <p className={estilos.detalle}>
            Si crees que deberías poder verla, escríbele al equipo de orientación de tu universidad.
          </p>
        </div>
        <EnlaceBoton to={inicio} variante="primario" replace className={estilos.boton}>
          Ir a mi inicio
        </EnlaceBoton>
      </div>
    </div>
  );
}
