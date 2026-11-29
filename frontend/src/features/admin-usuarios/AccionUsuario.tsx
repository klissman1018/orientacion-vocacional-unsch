import { useState } from 'react';
import { mensajeDeError } from '../../shared/errores/mensajes';
import { ErrorApi } from '../../shared/http/problema';
import { Aviso } from '../../shared/ui/Aviso';
import { BotonPrimario } from '../../shared/ui/boton/BotonPrimario';
import { BotonSecundario } from '../../shared/ui/boton/BotonSecundario';
import { CampoContrasena } from '../../shared/ui/campos/CampoContrasena';
import { HojaInferior } from '../../shared/ui/HojaInferior';
import { esquemaPassword } from '../../shared/validacion/reglas';
import { type UsuarioAdmin, useAsignarPasswordTemporal, useReactivar, useSuspender } from './api';
import { nombreVisible } from './textos';
import estilos from './admin-usuarios.module.css';

export type TipoAccion = 'suspender' | 'reactivar' | 'password';

export interface AccionUsuarioProps {
  usuario: UsuarioAdmin | null;
  accion: TipoAccion | null;
  onCerrar: () => void;
}

/**
 * Confirmación accesible de cada acción sobre una cuenta (un `<dialog>` modal). Explica qué va a
 * pasar antes de hacerlo y muestra el error traducido sin cerrar el diálogo.
 */
export function AccionUsuario({ usuario, accion, onCerrar }: AccionUsuarioProps) {
  const suspender = useSuspender();
  const reactivar = useReactivar();
  const asignar = useAsignarPasswordTemporal();
  const [password, setPassword] = useState('');
  const [errorCampo, setErrorCampo] = useState<string | undefined>();
  const [listo, setListo] = useState(false);

  const mutacion =
    accion === 'suspender' ? suspender : accion === 'reactivar' ? reactivar : asignar;
  const abierto = usuario !== null && accion !== null;

  const cerrar = () => {
    suspender.reset();
    reactivar.reset();
    asignar.reset();
    setPassword('');
    setErrorCampo(undefined);
    setListo(false);
    onCerrar();
  };

  if (!usuario || !accion) {
    return (
      <HojaInferior abierta={false} onCerrar={cerrar} titulo="">
        {null}
      </HojaInferior>
    );
  }

  const nombre = nombreVisible(usuario);
  const errorGeneral =
    mutacion.error && !(mutacion.error instanceof ErrorApi && mutacion.error.code === 'validacion')
      ? mensajeDeError(mutacion.error)
      : null;

  const confirmar = () => {
    if (accion === 'suspender') suspender.mutate(usuario.id, { onSuccess: cerrar });
    else if (accion === 'reactivar') reactivar.mutate(usuario.id, { onSuccess: cerrar });
    else {
      const valida = esquemaPassword.safeParse(password);
      if (!valida.success) {
        setErrorCampo(valida.error.issues[0]?.message);
        return;
      }
      setErrorCampo(undefined);
      asignar.mutate(
        { id: usuario.id, passwordTemporal: password },
        {
          onSuccess: () => setListo(true),
          onError: (error) => {
            if (error instanceof ErrorApi) setErrorCampo(error.errorDe('passwordTemporal'));
          },
        },
      );
    }
  };

  const textos = {
    suspender: {
      titulo: `Suspender a ${nombre}`,
      detalle:
        'No podrá ingresar hasta que reactives su cuenta. Las sesiones que tenga abiertas se cierran ahora.',
      boton: 'Sí, suspender',
    },
    reactivar: {
      titulo: `Reactivar a ${nombre}`,
      detalle: 'Podrá volver a ingresar con su contraseña de siempre.',
      boton: 'Sí, reactivar',
    },
    password: {
      titulo: `Contraseña temporal para ${nombre}`,
      detalle:
        'Sus sesiones se cierran y, al ingresar con esta contraseña, tendrá que elegir una nueva.',
      boton: 'Asignar contraseña',
    },
  }[accion];

  return (
    <HojaInferior abierta={abierto} onCerrar={cerrar} titulo={textos.titulo}>
      {listo ? (
        <div className={estilos.dialogo}>
          <Aviso variante="exito" titulo="Listo, asignamos la contraseña temporal.">
            Comunícasela en persona o por un canal seguro: no la enviamos por correo.
          </Aviso>
          <BotonSecundario onClick={cerrar}>Cerrar</BotonSecundario>
        </div>
      ) : (
        <form
          className={estilos.dialogo}
          noValidate
          onSubmit={(evento) => {
            evento.preventDefault();
            confirmar();
          }}
        >
          <p className={estilos.detalleDialogo}>{textos.detalle}</p>
          <p className={estilos.cuentaDialogo}>{usuario.email}</p>
          {accion === 'password' && (
            <CampoContrasena
              etiqueta="Contraseña temporal"
              value={password}
              onChange={(evento) => setPassword(evento.target.value)}
              error={errorCampo}
            />
          )}
          {errorGeneral && <Aviso variante="error" titulo={errorGeneral} />}
          <div className={estilos.accionesDialogo}>
            <BotonSecundario onClick={cerrar}>Cancelar</BotonSecundario>
            <BotonPrimario type="submit" cargando={mutacion.isPending} textoCargando="Un momento">
              {textos.boton}
            </BotonPrimario>
          </div>
        </form>
      )}
    </HojaInferior>
  );
}
