import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import { z } from '../../shared/validacion/zod';
import { mensajeDeError } from '../../shared/errores/mensajes';
import { ErrorApi } from '../../shared/http/problema';
import { Aviso } from '../../shared/ui/Aviso';
import { BotonPrimario } from '../../shared/ui/boton/BotonPrimario';
import { CampoContrasena } from '../../shared/ui/campos/CampoContrasena';
import { CampoTexto } from '../../shared/ui/campos/CampoTexto';
import { OpcionTarjeta } from '../../shared/ui/OpcionTarjeta';
import { esquemaEmail, esquemaNombres, esquemaPassword } from '../../shared/validacion/reglas';
import { useCrearUsuario } from './api';
import banda from '../../shared/ui/pantalla-banda.module.css';
import estilos from './admin-usuarios.module.css';

const esquema = z.object({
  rol: z.enum(['orientador', 'administrador'], { error: 'Elige orientador o administrador.' }),
  email: esquemaEmail,
  nombres: esquemaNombres,
  apellidos: esquemaNombres,
  passwordTemporal: esquemaPassword,
});
type Entrada = z.input<typeof esquema>;
type Salida = z.output<typeof esquema>;
type Campo = keyof Entrada;

const CAMPOS: readonly Campo[] = ['rol', 'email', 'nombres', 'apellidos', 'passwordTemporal'];

/** `/admin/usuarios/nuevo` (FR-019): solo personal; los estudiantes se registran solos. */
export function CrearUsuario() {
  const navigate = useNavigate();
  const crear = useCrearUsuario();
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<Entrada, unknown, Salida>({
    resolver: zodResolver(esquema),
    defaultValues: { email: '', nombres: '', apellidos: '', passwordTemporal: '' },
  });

  const enviar = handleSubmit((datos) => {
    setErrorGeneral(null);
    crear.mutate(datos, {
      onSuccess: (creado) => void navigate('/admin/usuarios', { state: { creado: creado.email } }),
      onError: (error) => {
        if (error instanceof ErrorApi && error.code === 'correo_registrado') {
          setError(
            'email',
            { message: 'Ya existe una cuenta con este correo.' },
            { shouldFocus: true },
          );
          return;
        }
        const deCampo =
          error instanceof ErrorApi
            ? error.errors.filter((e) => (CAMPOS as readonly string[]).includes(e.campo))
            : [];
        if (deCampo.length > 0) {
          deCampo.forEach(({ campo, mensaje }, i) =>
            setError(campo as Campo, { message: mensaje }, { shouldFocus: i === 0 }),
          );
          return;
        }
        setErrorGeneral(mensajeDeError(error));
      },
    });
  });

  return (
    <div className={`${banda.pantalla} ${banda.angosto}`} data-pantalla-completa>
      <div className={banda.banda}>
        <div className={banda.cabecera}>
          <Link to="/admin/usuarios" className={estilos.volver}>
            Volver a usuarios
          </Link>
          <h1 className={estilos.titulo}>Crear una cuenta</h1>
          <p className={estilos.resumen}>
            Para el equipo de la universidad. Los postulantes y estudiantes crean su propia cuenta.
          </p>
        </div>
      </div>

      <div className={`${banda.cuerpo} ${estilos.pagina}`}>
        <form className={estilos.formulario} onSubmit={enviar} noValidate>
          <Controller
            control={control}
            name="rol"
            render={({ field, fieldState }) => (
              <fieldset
                className={estilos.opcionesRol}
                aria-describedby={fieldState.error ? 'error-rol' : undefined}
              >
                <legend className={estilos.leyenda}>¿Qué tipo de cuenta?</legend>
                <OpcionTarjeta
                  nombre="rol"
                  valor="orientador"
                  elegida={field.value === 'orientador'}
                  onElegir={field.onChange}
                  titulo="Orientador"
                  descripcion="Acompaña a los postulantes y verá los reportes."
                />
                <OpcionTarjeta
                  nombre="rol"
                  valor="administrador"
                  elegida={field.value === 'administrador'}
                  onElegir={field.onChange}
                  titulo="Administrador"
                  descripcion="Gestiona las cuentas de la universidad."
                />
                {fieldState.error && (
                  <p id="error-rol" role="alert" className={estilos.resumen}>
                    {fieldState.error.message}
                  </p>
                )}
              </fieldset>
            )}
          />

          <CampoTexto
            etiqueta="Correo"
            type="email"
            inputMode="email"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            error={errors.email?.message}
            {...register('email')}
          />
          <CampoTexto
            etiqueta="Nombres"
            autoComplete="off"
            autoCapitalize="words"
            error={errors.nombres?.message}
            {...register('nombres')}
          />
          <CampoTexto
            etiqueta="Apellidos"
            autoComplete="off"
            autoCapitalize="words"
            error={errors.apellidos?.message}
            {...register('apellidos')}
          />
          <Controller
            control={control}
            name="passwordTemporal"
            render={({ field, fieldState }) => (
              <CampoContrasena
                etiqueta="Contraseña temporal"
                ayuda="La persona la cambiará al ingresar por primera vez."
                name={field.name}
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                ref={field.ref}
                error={fieldState.error?.message}
              />
            )}
          />

          {errorGeneral && <Aviso variante="error" titulo={errorGeneral} />}

          <BotonPrimario type="submit" cargando={crear.isPending} textoCargando="Creando la cuenta">
            Crear cuenta
          </BotonPrimario>
        </form>
      </div>
    </div>
  );
}
