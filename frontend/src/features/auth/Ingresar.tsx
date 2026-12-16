import { zodResolver } from '@hookform/resolvers/zod';
import { useCallback, useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { z } from '../../shared/validacion/zod';
import { useAuth } from '../../app/auth/contexto';
import { inicioPorRol, volverSeguro } from '../../app/auth/redirecciones';
import { mensajeDeError, minutosDe } from '../../shared/errores/mensajes';
import { ErrorApi } from '../../shared/http/problema';
import { Aviso } from '../../shared/ui/Aviso';
import { BotonPrimario } from '../../shared/ui/boton/BotonPrimario';
import { CampoContrasena } from '../../shared/ui/campos/CampoContrasena';
import { CampoTexto } from '../../shared/ui/campos/CampoTexto';
import { Wari } from '../../shared/ui/wari/Wari';
import fotoPortada from '../../assets/fotos/portada-canon.webp';
import { esquemaEmail } from '../../shared/validacion/reglas';
import { useIniciarSesion } from './api';
import marco from '../../shared/ui/pantalla-con-foto.module.css';
import estilos from './ingresar.module.css';

const esquema = z.object({
  email: esquemaEmail,
  // Al ingresar no se exige la política: solo que la escriba.
  password: z.string().min(1, { error: 'Escribe tu contraseña.' }),
});
type Entrada = z.input<typeof esquema>;
type Salida = z.output<typeof esquema>;

/** `m:ss` para la cuenta regresiva del bloqueo. */
function formatoCuenta(segundos: number): string {
  const m = Math.floor(segundos / 60);
  const s = segundos % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/** Segundos que faltan hasta `hasta` (ms), redondeados hacia arriba. */
const restantes = (hasta: number) => Math.max(0, Math.ceil((hasta - Date.now()) / 1000));

/**
 * Cuenta regresiva desde `Retry-After`. El reloj visible no se anuncia cada segundo: el lector
 * de pantalla oye el aviso una vez, con los minutos (DESIGN.md §10).
 */
function useCuentaRegresiva(hasta: number | null, alTerminar: () => void): number {
  const [segundos, setSegundos] = useState(() => (hasta ? restantes(hasta) : 0));

  useEffect(() => {
    if (!hasta) return;
    setSegundos(restantes(hasta));
    const intervalo = window.setInterval(() => {
      const quedan = restantes(hasta);
      setSegundos(quedan);
      if (quedan === 0) {
        window.clearInterval(intervalo);
        alTerminar();
      }
    }, 1000);
    return () => window.clearInterval(intervalo);
  }, [hasta, alTerminar]);

  return hasta ? segundos : 0;
}

/** `/ingresar`: inicio de sesión con correo y contraseña (US2). */
export function Ingresar() {
  const { estado, usuario, iniciarSesion } = useAuth();
  const navigate = useNavigate();
  const [parametros] = useSearchParams();
  const ingreso = useIniciarSesion();
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null);
  const [bloqueadoHasta, setBloqueadoHasta] = useState<number | null>(null);
  const terminarBloqueo = useCallback(() => setBloqueadoHasta(null), []);
  const segundos = useCuentaRegresiva(bloqueadoHasta, terminarBloqueo);
  const bloqueado = bloqueadoHasta !== null && segundos > 0;

  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<Entrada, unknown, Salida>({
    resolver: zodResolver(esquema),
    defaultValues: { email: '', password: '' },
  });

  // Con sesión iniciada no tiene sentido ingresar otra vez.
  if (estado === 'autenticado' && usuario && !ingreso.isPending && !ingreso.isSuccess) {
    return <Navigate to={inicioPorRol(usuario.rol)} replace />;
  }

  const enviar = handleSubmit((datos) => {
    if (bloqueado) return;
    setErrorEnvio(null);
    ingreso.mutate(datos, {
      onSuccess: (sesion) => {
        iniciarSesion(sesion);
        // Si tiene pendientes, `RutaProtegida` lo lleva a resolverlos primero.
        void navigate(volverSeguro(parametros.get('volver'), inicioPorRol(sesion.usuario.rol)), {
          replace: true,
        });
      },
      onError: (error) => {
        if (error instanceof ErrorApi && error.code === 'cuenta_bloqueada_temporalmente') {
          setBloqueadoHasta(Date.now() + (error.retryAfter ?? 60) * 1000);
          return;
        }
        setErrorEnvio(mensajeDeError(error));
      },
    });
  });

  const sesionTerminada = parametros.get('motivo') === 'sesion';

  return (
    <div className={marco.marco} data-pantalla-completa>
      <div className={marco.foto}>
        <img
          src={fotoPortada}
          alt="Joven de espaldas, sentado al borde de un cañón, mirando el río que rodea una gran roca"
          width={1600}
          height={1173}
          fetchPriority="high"
        />
      </div>

      <div className={marco.lado}>
        <div className={marco.columna}>
          <Link to="/" className={marco.volver} aria-label="Volver">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </Link>

          <form className={estilos.ingresar} onSubmit={enviar} noValidate>
            <div className={estilos.encabezado}>
              <Wari tamano={82} className={estilos.wari} />
              <h1 className={estilos.titulo}>¡Qué bueno verte de nuevo!</h1>
            </div>

            {sesionTerminada && !errorEnvio && !bloqueado && (
              <Aviso variante="vacio" titulo="Tu sesión terminó. Ingresa de nuevo." />
            )}

            <div className={estilos.campos}>
              <CampoTexto
                etiqueta="Correo"
                type="email"
                inputMode="email"
                autoComplete="username"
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
            </div>

            {bloqueado && (
              <div
                role="status"
                aria-live="polite"
                aria-labelledby="titulo-bloqueo"
                className={estilos.bloqueo}
              >
                <p id="titulo-bloqueo" className={estilos.tituloBloqueo}>
                  Hiciste varios intentos seguidos. Podrás intentarlo de nuevo en
                  <span className="solo-lector"> {minutosDe(segundos)} minutos</span>
                </p>
                <p className={estilos.reloj} aria-hidden="true">
                  {formatoCuenta(segundos)}
                </p>
                <p className={estilos.detalle}>
                  Si olvidaste tu contraseña, pide ayuda al equipo de orientación de tu universidad.
                </p>
              </div>
            )}

            {errorEnvio && (
              <Aviso
                variante="error"
                titulo={errorEnvio}
                onReintentar={
                  ingreso.error instanceof ErrorApi && ingreso.error.esTransitorio
                    ? () => void enviar()
                    : undefined
                }
              />
            )}

            <div className={estilos.acciones}>
              <BotonPrimario
                type="submit"
                disabled={bloqueado}
                cargando={ingreso.isPending}
                textoCargando="Ingresando"
              >
                {bloqueado ? 'Espera para volver a intentar' : 'Ingresar'}
              </BotonPrimario>
              <p className={estilos.alternativa}>
                ¿Aún no tienes cuenta? <Link to="/registro/rol">Crea tu cuenta</Link>
              </p>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
