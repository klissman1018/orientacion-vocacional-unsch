import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useAuth } from '../../app/auth/contexto';
import { RUTAS } from '../../app/auth/redirecciones';
import { mensajeDeError } from '../../shared/errores/mensajes';
import { ErrorApi } from '../../shared/http/problema';
import * as token from '../../shared/http/token';
import { Aviso } from '../../shared/ui/Aviso';
import { BotonPrimario } from '../../shared/ui/boton/BotonPrimario';
import { BotonSecundario } from '../../shared/ui/boton/BotonSecundario';
import { CampoContrasena } from '../../shared/ui/campos/CampoContrasena';
import { HojaInferior } from '../../shared/ui/HojaInferior';
import { BurbujaWari } from '../../shared/ui/wari/BurbujaWari';
import { DIAS_GRACIA, fechaLarga, useSolicitarEliminacion } from './api';
import banda from '../../shared/ui/pantalla-banda.module.css';
import estilos from './cuenta.module.css';

/** Despedida tras pedir la eliminación: la sesión local ya está cerrada. */
function Despedida({ fecha, onSalir }: { fecha: string; onSalir: () => void }) {
  return (
    <div className={`${banda.pantalla} ${banda.angosto}`} data-pantalla-completa>
      <div className={banda.banda}>
        <div className={banda.cabecera}>
          <BurbujaWari como="h1" sinBurbuja>
            Tu cuenta se eliminará el {fechaLarga(fecha)}.
          </BurbujaWari>
        </div>
      </div>
      <div className={`${banda.cuerpo} ${estilos.cuenta}`}>
        <div className={banda.panel}>
          <p>Cerramos tu sesión en todos tus dispositivos.</p>
          <p>
            Si cambias de opinión, ingresa antes de esa fecha con tu correo y tu contraseña y
            cancela la eliminación.
          </p>
        </div>
        <BotonPrimario onClick={onSalir}>Ir al inicio</BotonPrimario>
      </div>
    </div>
  );
}

/**
 * `/cuenta/eliminar` (US6, FR-030): explica qué se borra y qué se conserva, pide la contraseña y
 * una confirmación. Al terminar, la API ya cerró todas las sesiones: aquí se borra el token de
 * la memoria y se muestra la despedida con la fecha.
 */
export function EliminarCuenta() {
  const { cerrarSesion } = useAuth();
  const solicitud = useSolicitarEliminacion();
  const campo = useRef<HTMLInputElement>(null);
  const [password, setPassword] = useState('');
  const [errorCampo, setErrorCampo] = useState<string | undefined>();
  const [confirmando, setConfirmando] = useState(false);
  const [fecha, setFecha] = useState<string | null>(null);
  const [enfocar, setEnfocar] = useState(0);

  // Después de que la hoja se cierra (y devuelve el foco), el foco va al campo con error.
  useEffect(() => {
    if (enfocar > 0) campo.current?.focus();
  }, [enfocar]);

  if (fecha) {
    return (
      <Despedida
        fecha={fecha}
        onSalir={() => void cerrarSesion({ soloLocal: true, destino: RUTAS.bienvenida })}
      />
    );
  }

  const pedirConfirmacion = () => {
    solicitud.reset();
    if (!password) {
      setErrorCampo('Escribe tu contraseña.');
      setEnfocar((n) => n + 1);
      return;
    }
    setErrorCampo(undefined);
    setConfirmando(true);
  };

  const eliminar = () => {
    solicitud.mutate(password, {
      onSuccess: ({ fechaAnonimizacion }) => {
        // La API revocó todas las sesiones y borró la cookie: el token en memoria ya no sirve.
        token.limpiar();
        setConfirmando(false);
        setFecha(fechaAnonimizacion);
      },
      onError: (error) => {
        // Se cierra la hoja para que el mensaje quede a la vista.
        setConfirmando(false);
        if (
          error instanceof ErrorApi &&
          (error.code === 'password_actual_incorrecta' || error.code === 'validacion')
        ) {
          setErrorCampo(
            error.code === 'validacion' ? 'Escribe tu contraseña.' : mensajeDeError(error),
          );
          setEnfocar((n) => n + 1);
        }
      },
    });
  };

  const errorGeneral =
    solicitud.error &&
    !(
      solicitud.error instanceof ErrorApi &&
      ['password_actual_incorrecta', 'validacion'].includes(solicitud.error.code)
    )
      ? mensajeDeError(solicitud.error)
      : null;

  return (
    <form
      className={`${banda.pantalla} ${banda.angosto}`}
      data-pantalla-completa
      noValidate
      onSubmit={(evento) => {
        evento.preventDefault();
        pedirConfirmacion();
      }}
    >
      <div className={banda.banda}>
        <div className={banda.cabecera}>
          <h1>Eliminar mi cuenta</h1>
        </div>
      </div>

      <div className={`${banda.cuerpo} ${estilos.cuenta}`}>
        <section className={estilos.seccion} aria-labelledby="titulo-se-borra">
          <h2 id="titulo-se-borra" className={estilos.subtitulo}>
            Qué se borra
          </h2>
          <ul className={estilos.lista}>
            <li>Tu correo y tu contraseña.</li>
            <li>Tus nombres, apellidos y año de nacimiento.</li>
            <li>Tu colegio, tu carrera y tus preferencias.</li>
            <li>El correo de tu mamá, papá o tutor, si lo diste.</li>
          </ul>
        </section>

        <section className={estilos.seccion} aria-labelledby="titulo-se-conserva">
          <h2 id="titulo-se-conserva" className={estilos.subtitulo}>
            Qué se conserva
          </h2>
          <p>
            La constancia de que aceptaste los términos de uso y la política de privacidad (qué
            versión y cuándo), sin ningún dato tuyo. La ley nos pide guardarla.
          </p>
        </section>

        <div className={banda.panel}>
          <p className={estilos.plazoTitulo}>Tienes {DIAS_GRACIA} días para arrepentirte.</p>
          <p>
            Cerramos tu sesión ahora. Si ingresas antes de que pase el plazo, puedes cancelar la
            eliminación y todo queda como estaba.
          </p>
        </div>

        <CampoContrasena
          ref={campo}
          etiqueta="Tu contraseña"
          ayuda="Para confirmar que eres tú."
          conReglas={false}
          autoComplete="current-password"
          name="password"
          value={password}
          onChange={(evento) => setPassword(evento.target.value)}
          error={errorCampo}
        />

        {errorGeneral && (
          <Aviso
            variante="error"
            titulo={errorGeneral}
            onReintentar={
              solicitud.error instanceof ErrorApi && solicitud.error.esTransitorio
                ? () => setConfirmando(true)
                : undefined
            }
          />
        )}

        <div className={estilos.acciones}>
          <BotonPrimario type="submit">Eliminar mi cuenta</BotonPrimario>
          <p className={estilos.alternativa}>
            <Link to="/cuenta">Volver a mi cuenta</Link>
          </p>
        </div>
      </div>

      <HojaInferior
        abierta={confirmando}
        onCerrar={() => setConfirmando(false)}
        titulo="¿Seguro que quieres eliminar tu cuenta?"
      >
        <div className={estilos.dialogo}>
          <p>
            Tu cuenta se desactiva ahora y tus datos se borran para siempre en {DIAS_GRACIA} días,
            si no cancelas antes.
          </p>
          <div className={estilos.accionesDialogo}>
            <BotonSecundario onClick={() => setConfirmando(false)}>
              No, conservar mi cuenta
            </BotonSecundario>
            <BotonPrimario
              onClick={eliminar}
              cargando={solicitud.isPending}
              textoCargando="Eliminando tu cuenta"
            >
              Sí, eliminar mi cuenta
            </BotonPrimario>
          </div>
        </div>
      </HojaInferior>
    </form>
  );
}
