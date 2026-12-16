import { Navigate, useNavigate } from 'react-router';
import { useAuth } from '../../app/auth/contexto';
import { inicioPorRol } from '../../app/auth/redirecciones';
import { mensajeDeError } from '../../shared/errores/mensajes';
import { ErrorApi } from '../../shared/http/problema';
import { Aviso } from '../../shared/ui/Aviso';
import { BotonPrimario } from '../../shared/ui/boton/BotonPrimario';
import { BotonSecundario } from '../../shared/ui/boton/BotonSecundario';
import { BurbujaWari } from '../../shared/ui/wari/BurbujaWari';
import { fechaLarga, useCancelarEliminacion } from './api';
import banda from '../../shared/ui/pantalla-banda.module.css';
import estilos from './cuenta.module.css';

/**
 * `/cancelar-eliminacion` (FR-031a): la persona ingresó durante el plazo con el token
 * restringido. Puede cancelar la eliminación (y recibe una sesión normal) o salir.
 */
export function CancelarEliminacion() {
  const { usuario, iniciarSesion, cerrarSesion } = useAuth();
  const navigate = useNavigate();
  const cancelacion = useCancelarEliminacion();

  if (!usuario) return null;
  if (!usuario.eliminacion) return <Navigate to={inicioPorRol(usuario.rol)} replace />;

  const cancelar = () => {
    cancelacion.mutate(undefined, {
      onSuccess: (sesion) => {
        iniciarSesion(sesion);
        void navigate(inicioPorRol(sesion.usuario.rol), { replace: true });
      },
    });
  };

  return (
    <div className={`${banda.pantalla} ${banda.angosto}`} data-pantalla-completa>
      <div className={banda.banda}>
        <div className={banda.cabecera}>
          <BurbujaWari como="h1" sinBurbuja>
            Tu cuenta se eliminará el {fechaLarga(usuario.eliminacion.fechaAnonimizacion)}.
          </BurbujaWari>
        </div>
      </div>

      <div className={`${banda.cuerpo} ${estilos.cuenta}`}>
        <div className={banda.panel}>
          <p>
            Si cancelas la eliminación, tu cuenta vuelve a estar activa con todos tus datos, como la
            dejaste.
          </p>
          <p>Si sales, la eliminación sigue en curso.</p>
        </div>

        {cancelacion.isError && (
          <Aviso
            variante="error"
            titulo={mensajeDeError(cancelacion.error)}
            onReintentar={
              cancelacion.error instanceof ErrorApi && cancelacion.error.esTransitorio
                ? cancelar
                : undefined
            }
          />
        )}

        <div className={estilos.acciones}>
          <BotonPrimario
            onClick={cancelar}
            cargando={cancelacion.isPending}
            textoCargando="Cancelando la eliminación"
          >
            Cancelar la eliminación
          </BotonPrimario>
          <BotonSecundario onClick={() => void cerrarSesion()}>Salir</BotonSecundario>
        </div>
      </div>
    </div>
  );
}
