import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Navigate, useNavigate } from 'react-router';
import { useAuth } from '../../../app/auth/contexto';
import { mensajeDeError } from '../../../shared/errores/mensajes';
import { ErrorApi } from '../../../shared/http/problema';
import type { TipoDocumentoLegal } from '../../../shared/http/tipos';
import { Aviso } from '../../../shared/ui/Aviso';
import { BotonPrimario } from '../../../shared/ui/boton/BotonPrimario';
import { EnlaceBoton } from '../../../shared/ui/boton/EnlaceBoton';
import { Casilla } from '../../../shared/ui/campos/Casilla';
import { CampoTexto } from '../../../shared/ui/campos/CampoTexto';
import { HojaInferior } from '../../../shared/ui/HojaInferior';
import { BurbujaWari } from '../../../shared/ui/wari/BurbujaWari';
import {
  anioActualLima,
  crearEsquemaAnioNacimiento,
  crearEsquemaEmailTutor,
  esMenorDe14,
  MENSAJES,
  requiereTutor,
} from '../../../shared/validacion/reglas';
import { ContenidoLegal } from '../../legal/ContenidoLegal';
import { describirVersion, useVigentes } from '../../legal/api';
import { type DatosRegistro, useRegistrar } from '../api';
import { useRegistro } from './contexto';
import estilos from './registro.module.css';

interface Formulario {
  anioNacimiento: string;
  declaracionTutor: boolean;
  emailTutor: string;
  terminos: boolean;
  privacidad: boolean;
}

/** Error general del envío: qué pasó y qué puede hacer la persona. */
interface ErrorEnvio {
  mensaje: string;
  reintentar?: boolean;
  accion?: 'ingresar' | 'cambiar-correo';
}

const ANIO_COMPLETO = /^\d{4}$/;

/**
 * Paso 3 de 3: año de nacimiento, autorización del tutor (14 a 17), aceptación de los
 * documentos y envío del registro (US1, FR-004 a FR-007).
 */
export function PasoDatos() {
  const anioActual = useRef(anioActualLima()).current;
  const { borrador, password, actualizar, descartar } = useRegistro();
  const { iniciarSesion } = useAuth();
  const navigate = useNavigate();
  const vigentes = useVigentes();
  const registro = useRegistrar();
  const [documentoAbierto, setDocumentoAbierto] = useState<TipoDocumentoLegal | null>(null);
  const [errorEnvio, setErrorEnvio] = useState<ErrorEnvio | null>(null);
  const ultimoEnvio = useRef<DatosRegistro | null>(null);
  /** Al salir (éxito o menor de 14) se descarta el borrador: los guards no deben redirigir. */
  const saliendo = useRef(false);

  const {
    register,
    handleSubmit,
    watch,
    setError,
    setValue,
    formState: { errors },
  } = useForm<Formulario>({
    defaultValues: {
      anioNacimiento: borrador.anioNacimiento ?? '',
      declaracionTutor: borrador.declaracionTutor ?? false,
      emailTutor: borrador.emailTutor ?? '',
      // Nunca vienen marcadas (FR-004).
      terminos: false,
      privacidad: false,
    },
  });

  // Guarda en el borrador lo que no es sensible, para no perderlo si falla la red.
  useEffect(() => {
    const { unsubscribe } = watch((valores, { name }) => {
      if (name === 'anioNacimiento' || name === 'declaracionTutor' || name === 'emailTutor') {
        actualizar({
          anioNacimiento: valores.anioNacimiento,
          declaracionTutor: valores.declaracionTutor,
          emailTutor: valores.emailTutor,
        });
      }
    });
    return unsubscribe;
  }, [watch, actualizar]);

  const anioTexto = watch('anioNacimiento');
  const anio = ANIO_COMPLETO.test(anioTexto) ? Number(anioTexto) : null;
  const pideTutor = anio !== null && requiereTutor(anio, anioActual);

  if (saliendo.current) return null;
  if (!borrador.rol) return <Navigate to="/registro/rol" replace />;
  if (!borrador.email || !password) return <Navigate to="/registro/cuenta" replace />;
  const rol = borrador.rol;
  const email = borrador.email;

  const irAMenor = () => {
    saliendo.current = true;
    descartar();
    void navigate('/registro/menor', { replace: true });
  };

  const enviar = (datos: DatosRegistro) => {
    ultimoEnvio.current = datos;
    setErrorEnvio(null);
    registro.mutate(datos, {
      onSuccess: (sesion) => {
        saliendo.current = true;
        descartar();
        iniciarSesion(sesion);
        void navigate('/inicio', { replace: true });
      },
      onError: (error) => manejarError(error),
    });
  };

  const manejarError = (error: unknown) => {
    if (!(error instanceof ErrorApi)) {
      setErrorEnvio({ mensaje: mensajeDeError(error), reintentar: true });
      return;
    }
    switch (error.code) {
      case 'menor_de_14':
        irAMenor();
        return;
      case 'tutor_requerido':
        setError('declaracionTutor', { message: MENSAJES.tutor }, { shouldFocus: true });
        return;
      case 'version_desactualizada':
        // Se vuelve a pedir que lea y acepte la versión nueva.
        setValue('terminos', false);
        setValue('privacidad', false);
        void vigentes.refetch();
        setErrorEnvio({ mensaje: mensajeDeError(error) });
        return;
      case 'correo_registrado':
      case 'eliminacion_en_curso':
        setErrorEnvio({ mensaje: mensajeDeError(error), accion: 'ingresar' });
        return;
      case 'validacion': {
        let enEstePaso = false;
        for (const { campo, mensaje } of error.errors) {
          if (campo === 'anioNacimiento' || campo === 'emailTutor') {
            setError(campo, { message: mensaje }, { shouldFocus: !enEstePaso });
            enEstePaso = true;
          }
        }
        if (!enEstePaso) {
          setErrorEnvio({
            mensaje: 'Revisa tu correo y tu contraseña en el paso anterior.',
            accion: 'cambiar-correo',
          });
        }
        return;
      }
      default:
        setErrorEnvio({ mensaje: mensajeDeError(error), reintentar: error.esTransitorio });
    }
  };

  const crearCuenta = handleSubmit((valores) => {
    const resultadoAnio = crearEsquemaAnioNacimiento(anioActual).safeParse(
      ANIO_COMPLETO.test(valores.anioNacimiento) ? Number(valores.anioNacimiento) : Number.NaN,
    );
    const anioElegido = Number(valores.anioNacimiento);

    // Menor de 14: no se envía nada y no se guarda ningún dato (FR-005a).
    if (ANIO_COMPLETO.test(valores.anioNacimiento) && esMenorDe14(anioElegido, anioActual)) {
      irAMenor();
      return;
    }

    let valido = true;
    const marcar = (campo: keyof Formulario, mensaje: string) => {
      setError(campo, { message: mensaje }, { shouldFocus: valido });
      valido = false;
    };

    if (!resultadoAnio.success) marcar('anioNacimiento', MENSAJES.anioInvalido);
    const conTutor = resultadoAnio.success && requiereTutor(anioElegido, anioActual);
    if (conTutor && !valores.declaracionTutor) marcar('declaracionTutor', MENSAJES.tutor);
    const emailTutor = conTutor
      ? crearEsquemaEmailTutor(email).safeParse(valores.emailTutor)
      : null;
    if (emailTutor && !emailTutor.success) marcar('emailTutor', MENSAJES.emailTutor);
    if (!valores.terminos) marcar('terminos', MENSAJES.consentimientos);
    if (!valores.privacidad) marcar('privacidad', MENSAJES.consentimientos);

    const { terminos, privacidad } = vigentes.data ?? {};
    if (!valido || !terminos || !privacidad) return;

    enviar({
      rol,
      email,
      password,
      anioNacimiento: anioElegido,
      consentimientos: { terminosVersion: terminos.version, privacidadVersion: privacidad.version },
      ...(conTutor
        ? { declaracionTutor: true, emailTutor: emailTutor?.success ? emailTutor.data : undefined }
        : {}),
    });
  });

  const documento = documentoAbierto ? vigentes.data?.[documentoAbierto] : undefined;

  return (
    <form className={estilos.paso} onSubmit={crearCuenta} noValidate>
      <BurbujaWari como="h1" sinBurbuja>
        Casi listo. Cuéntanos un poco más.
      </BurbujaWari>

      <div className={estilos.campos}>
        <CampoTexto
          etiqueta="¿En qué año naciste?"
          ayuda="Solo el año. No te pedimos el día ni el mes."
          inputMode="numeric"
          autoComplete="bday-year"
          maxLength={4}
          placeholder={`Por ejemplo, ${anioActual - 17}`}
          error={errors.anioNacimiento?.message}
          {...register('anioNacimiento', {
            setValueAs: (valor: string) => valor.replace(/\D/g, ''),
          })}
        />

        {pideTutor && (
          <section className={estilos.tutor} aria-labelledby="titulo-tutor">
            <p id="titulo-tutor" className={estilos.etiquetaTutor}>
              Como tienes menos de 18 años
            </p>
            <Casilla error={errors.declaracionTutor?.message} {...register('declaracionTutor')}>
              Mi mamá, papá o tutor sabe que me registro y está de acuerdo.
            </Casilla>
            <CampoTexto
              etiqueta="Correo de tu mamá, papá o tutor (opcional)"
              type="email"
              inputMode="email"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              error={errors.emailTutor?.message}
              {...register('emailTutor')}
            />
          </section>
        )}

        {vigentes.isPending && (
          <Aviso variante="carga" titulo="Cargando los términos y la política…" />
        )}
        {vigentes.isError && (
          <Aviso
            variante="error"
            titulo="No pudimos cargar los términos. Revisa tu internet e inténtalo otra vez."
            onReintentar={() => void vigentes.refetch()}
          />
        )}
        {vigentes.data && (
          <>
            <div className={estilos.documento}>
              <Casilla error={errors.terminos?.message} {...register('terminos')}>
                Acepto los términos de uso
              </Casilla>
              <button
                type="button"
                className={estilos.leer}
                aria-haspopup="dialog"
                onClick={() => setDocumentoAbierto('terminos')}
              >
                Leer los términos de uso
              </button>
            </div>
            <div className={estilos.documento}>
              <Casilla error={errors.privacidad?.message} {...register('privacidad')}>
                Acepto la política de privacidad
              </Casilla>
              <button
                type="button"
                className={estilos.leer}
                aria-haspopup="dialog"
                onClick={() => setDocumentoAbierto('privacidad')}
              >
                Leer la política de privacidad
              </button>
            </div>
          </>
        )}
      </div>

      {errorEnvio && (
        <Aviso
          variante="error"
          titulo={errorEnvio.mensaje}
          onReintentar={
            errorEnvio.reintentar && ultimoEnvio.current
              ? () => enviar(ultimoEnvio.current!)
              : undefined
          }
          accion={
            errorEnvio.accion === 'ingresar' ? (
              <EnlaceBoton to="/ingresar">Ir a ingresar</EnlaceBoton>
            ) : errorEnvio.accion === 'cambiar-correo' ? (
              <EnlaceBoton to="/registro/cuenta">Revisar correo y contraseña</EnlaceBoton>
            ) : undefined
          }
        />
      )}

      <div className={estilos.acciones}>
        <BotonPrimario
          type="submit"
          cargando={registro.isPending}
          textoCargando="Creando tu cuenta"
        >
          Crear mi cuenta
        </BotonPrimario>
      </div>

      <HojaInferior
        abierta={documento !== undefined}
        onCerrar={() => setDocumentoAbierto(null)}
        titulo={documento?.titulo ?? ''}
        nombreRegion={documento ? `Texto completo: ${documento.titulo}` : undefined}
      >
        {documento && (
          <>
            <p className={estilos.ayuda}>{describirVersion(documento)}</p>
            <ContenidoLegal markdown={documento.contenido} />
          </>
        )}
      </HojaInferior>
    </form>
  );
}
