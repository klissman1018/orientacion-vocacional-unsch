import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { Navigate, useNavigate } from 'react-router';
import { z } from '../../../shared/validacion/zod';
import { BotonPrimario } from '../../../shared/ui/boton/BotonPrimario';
import { CampoContrasena } from '../../../shared/ui/campos/CampoContrasena';
import { CampoTexto } from '../../../shared/ui/campos/CampoTexto';
import { esquemaEmail, esquemaPassword } from '../../../shared/validacion/reglas';
import { BurbujaWari } from '../../../shared/ui/wari/BurbujaWari';
import { useRegistro } from './contexto';
import estilos from './registro.module.css';

const esquema = z.object({ email: esquemaEmail, password: esquemaPassword });
type Entrada = z.input<typeof esquema>;
type Salida = z.output<typeof esquema>;

/** Paso 2 de 3: correo y contraseña, validados antes de enviar (US1-AS7). */
export function PasoCuenta() {
  const { borrador, password, actualizar, setPassword } = useRegistro();
  const navigate = useNavigate();
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<Entrada, unknown, Salida>({
    resolver: zodResolver(esquema),
    defaultValues: { email: borrador.email ?? '', password },
  });

  if (!borrador.rol) return <Navigate to="/registro/rol" replace />;

  const continuar = handleSubmit(({ email, password: nueva }) => {
    actualizar({ email });
    setPassword(nueva);
    void navigate('/registro/datos');
  });

  return (
    <form className={estilos.paso} onSubmit={continuar} noValidate>
      <BurbujaWari como="h1" sinBurbuja>
        Ahora crea tu cuenta.
      </BurbujaWari>

      <div className={estilos.campos}>
        <CampoTexto
          etiqueta="Correo"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="nombre@correo.com"
          error={errors.email?.message}
          {...register('email')}
        />
        <Controller
          control={control}
          name="password"
          render={({ field, fieldState }) => (
            <CampoContrasena
              etiqueta="Contraseña"
              ayuda="Con ella volverás a entrar. Nadie más debe conocerla."
              name={field.name}
              value={field.value}
              onChange={field.onChange}
              onBlur={field.onBlur}
              ref={field.ref}
              error={fieldState.error?.message}
            />
          )}
        />
      </div>

      <div className={estilos.acciones}>
        <BotonPrimario type="submit">Continuar</BotonPrimario>
      </div>
    </form>
  );
}
