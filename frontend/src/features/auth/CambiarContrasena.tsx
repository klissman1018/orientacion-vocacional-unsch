import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import { z } from '../../shared/validacion/zod';
import { useAuth } from '../../app/auth/contexto';
import { inicioPorRol } from '../../app/auth/redirecciones';
import { mensajeDeError, MENSAJES_ERROR } from '../../shared/errores/mensajes';
import { ErrorApi } from '../../shared/http/problema';
import { Aviso } from '../../shared/ui/Aviso';
import { BotonPrimario } from '../../shared/ui/boton/BotonPrimario';
import { BotonSecundario } from '../../shared/ui/boton/BotonSecundario';
import { CampoContrasena } from '../../shared/ui/campos/CampoContrasena';
import { BurbujaWari } from '../../shared/ui/wari/BurbujaWari';
import { esquemaPassword } from '../../shared/validacion/reglas';
import { useCambiarContrasena } from './api';
import banda from '../../shared/ui/pantalla-banda.module.css';
import estilos from './ingresar.module.css';

const esquema = z
  .object({
    actual: z.string().min(1, { error: 'Escribe tu contraseña actual.' }),
    nueva: esquemaPassword,
  })
  .refine(({ actual, nueva }) => actual !== nueva, {
    path: ['nueva'],
    error: MENSAJES_ERROR.password_igual_a_actual,
  });
type Entrada = z.input<typeof esquema>;
type Salida = z.output<typeof esquema>;

export interface CambiarContrasenaProps {
  /**
   * Cambio obligatorio (primer ingreso o contraseña temporal, R-14): explica por qué y oculta
   * la navegación. Por defecto, lo decide `debeCambiarPassword` de la sesión.
   */
  obligatorio?: boolean;
}

/** `/cambiar-contrasena` (FR-022). */
export function CambiarContrasena({ obligatorio }: CambiarContrasenaProps) {
  const { usuario, iniciarSesion, cerrarSesion } = useAuth();
  const navigate = useNavigate();
  const cambio = useCambiarContrasena();
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null);
  const esObligatorio = obligatorio ?? usuario?.debeCambiarPassword ?? false;

  const {
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<Entrada, unknown, Salida>({
    resolver: zodResolver(esquema),
    defaultValues: { actual: '', nueva: '' },
  });

  const guardar = handleSubmit((datos) => {
    setErrorEnvio(null);
    cambio.mutate(datos, {
      onSuccess: (sesion) => {
        iniciarSesion(sesion);
        void navigate(esObligatorio ? inicioPorRol(sesion.usuario.rol) : '/cuenta?cambio=ok', {
          replace: true,
        });
      },
      onError: (error) => {
        if (error instanceof ErrorApi) {
          if (error.code === 'password_actual_incorrecta') {
            setError('actual', { message: mensajeDeError(error) }, { shouldFocus: true });
            return;
          }
          if (error.code === 'password_igual_a_actual') {
            setError('nueva', { message: mensajeDeError(error) }, { shouldFocus: true });
            return;
          }
          const deCampo = error.errors.filter((e) => e.campo === 'actual' || e.campo === 'nueva');
          if (deCampo.length > 0) {
            deCampo.forEach(({ campo, mensaje }, i) =>
              setError(campo as 'actual' | 'nueva', { message: mensaje }, { shouldFocus: i === 0 }),
            );
            return;
          }
        }
        setErrorEnvio(mensajeDeError(error));
      },
    });
  });

  return (
    <form
      className={`${banda.pantalla} ${banda.angosto}`}
      onSubmit={guardar}
      noValidate
      data-pantalla-completa
    >
      <div className={banda.banda}>
        <div className={banda.cabecera}>
          <BurbujaWari como="h1" sinBurbuja>
            {esObligatorio
              ? 'Por seguridad, cambia tu contraseña antes de continuar'
              : 'Cambia tu contraseña'}
          </BurbujaWari>
        </div>
      </div>

      <div className={`${banda.cuerpo} ${estilos.ingresar}`}>
        <div className={estilos.campos}>
          <Controller
            control={control}
            name="actual"
            render={({ field, fieldState }) => (
              <CampoContrasena
                etiqueta={esObligatorio ? 'Contraseña que te dieron' : 'Contraseña actual'}
                conReglas={false}
                autoComplete="current-password"
                name={field.name}
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                ref={field.ref}
                error={fieldState.error?.message}
              />
            )}
          />
          <Controller
            control={control}
            name="nueva"
            render={({ field }) => (
              <CampoContrasena
                etiqueta="Contraseña nueva"
                ayuda="Solo tú debes conocerla."
                name={field.name}
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                ref={field.ref}
                error={errors.nueva?.message}
              />
            )}
          />
        </div>

        {errorEnvio && (
          <Aviso
            variante="error"
            titulo={errorEnvio}
            onReintentar={
              cambio.error instanceof ErrorApi && cambio.error.esTransitorio
                ? () => void guardar()
                : undefined
            }
          />
        )}

        <div className={estilos.acciones}>
          <BotonPrimario type="submit" cargando={cambio.isPending} textoCargando="Guardando">
            Guardar
          </BotonPrimario>
          {esObligatorio ? (
            <BotonSecundario onClick={() => void cerrarSesion()}>Salir</BotonSecundario>
          ) : (
            <p className={estilos.alternativa}>
              <Link to="/cuenta">Volver a mi cuenta</Link>
            </p>
          )}
        </div>
      </div>
    </form>
  );
}
