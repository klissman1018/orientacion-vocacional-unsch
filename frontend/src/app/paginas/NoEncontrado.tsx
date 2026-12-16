import { useContext } from 'react';
import { EnlaceBoton } from '../../shared/ui/boton/EnlaceBoton';
import { BurbujaWari } from '../../shared/ui/wari/BurbujaWari';
import { AuthContext } from '../auth/contexto';
import { inicioPorRol, RUTAS } from '../auth/redirecciones';
import estilos from './paginas.module.css';

/** 404: "No encontramos esta página" y un camino de vuelta (contracts/ui-rutas.md). */
export function NoEncontrado() {
  // Sin useAuth(): esta página también se muestra si el error ocurre fuera del AuthProvider.
  const usuario = useContext(AuthContext)?.usuario;
  const inicio = usuario ? inicioPorRol(usuario.rol) : RUTAS.bienvenida;

  return (
    <div className={estilos.pagina} data-pantalla-completa>
      <div className={estilos.columna}>
        <BurbujaWari sinBurbuja tamanoWari={72} className={estilos.wari}>
          Parece que tomamos otro camino. Volvamos juntos al inicio.
        </BurbujaWari>
        <div className={estilos.textos}>
          <h1>No encontramos esta página</h1>
          <p className={estilos.detalle}>
            Puede que el enlace esté incompleto o que la página ya no exista.
          </p>
        </div>
        <EnlaceBoton to={inicio} variante="primario" replace className={estilos.boton}>
          Ir al inicio
        </EnlaceBoton>
      </div>
    </div>
  );
}
