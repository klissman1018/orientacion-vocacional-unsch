import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from '../../shared/validacion/zod';
import { useAuth } from '../../app/auth/contexto';
import { mensajeDeError } from '../../shared/errores/mensajes';
import { ErrorApi } from '../../shared/http/problema';
import { Aviso } from '../../shared/ui/Aviso';
import { BotonPrimario } from '../../shared/ui/boton/BotonPrimario';
import { CampoSelect } from '../../shared/ui/campos/CampoSelect';
import { CampoTexto } from '../../shared/ui/campos/CampoTexto';
import { HojaInferior } from '../../shared/ui/HojaInferior';
import { BurbujaWari } from '../../shared/ui/wari/BurbujaWari';
import type { OpcionCarrera } from '../catalogo/api';
import { useCambiarAEstudiante } from './api';
import { esquemaCarreraSeccion } from './esquemas';
import { OpcionesCarrera } from './Secciones';
import estilos from './perfil.module.css';

type Entrada = z.input<typeof esquemaCarreraSeccion>;

export interface CambiarAEstudianteProps {
  abierto: boolean;
  onCerrar: () => void;
  carreras: OpcionCarrera[] | undefined;
  cargandoCarreras: boolean;
}

/**
 * "Ya ingresé, ahora soy estudiante" (FR-027): pide la carrera y el ciclo (opcionales), confirma
 * y, al terminar, Wari celebra. Es el único lugar del perfil con un botón naranja.
 */
export function CambiarAEstudiante({
  abierto,
  onCerrar,
  carreras,
  cargandoCarreras,
}: CambiarAEstudianteProps) {
  const { iniciarSesion } = useAuth();
  const cambio = useCambiarAEstudiante();
  const [listo, setListo] = useState(false);
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);
  const tituloCelebracion = useRef<HTMLParagraphElement>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<Entrada, unknown, z.output<typeof esquemaCarreraSeccion>>({
    resolver: zodResolver(esquemaCarreraSeccion),
    defaultValues: { carreraId: '', ciclo: '' },
  });

  // El foco pasa al mensaje de celebración para que el lector de pantalla lo anuncie.
  useEffect(() => {
    if (listo) tituloCelebracion.current?.focus();
  }, [listo]);

  const confirmar = handleSubmit(({ carreraId, ciclo }) => {
    setErrorGeneral(null);
    cambio.mutate(
      { ...(carreraId ? { carreraId } : {}), ...(ciclo !== null ? { ciclo } : {}) },
      {
        onSuccess: (sesion) => {
          iniciarSesion(sesion);
          setListo(true);
        },
        onError: (error) => {
          const deCampo =
            error instanceof ErrorApi
              ? error.errors.filter((e) => e.campo === 'carreraId' || e.campo === 'ciclo')
              : [];
          if (deCampo.length > 0) {
            deCampo.forEach(({ campo, mensaje }) =>
              setError(campo as 'carreraId' | 'ciclo', { message: mensaje }),
            );
            return;
          }
          setErrorGeneral(mensajeDeError(error));
        },
      },
    );
  });

  const cerrar = () => {
    setListo(false);
    onCerrar();
  };

  return (
    <HojaInferior abierta={abierto} onCerrar={cerrar} titulo="Ya ingresé, ahora soy estudiante">
      {listo ? (
        <div className={estilos.celebracion}>
          <BurbujaWari expresion="celebra" tamanoWari={72} sinBurbuja>
            ¡Lo logramos!
          </BurbujaWari>
          <p ref={tituloCelebracion} tabIndex={-1} className={estilos.mensajeCelebracion}>
            ¡Felicitaciones! Ya eres estudiante de la universidad.
          </p>
          <p className={estilos.dato}>Ahora tu perfil te pregunta por tu carrera y tu ciclo.</p>
          <BotonPrimario onClick={cerrar}>Ver mi perfil</BotonPrimario>
        </div>
      ) : (
        <form className={estilos.formulario} onSubmit={confirmar} noValidate>
          <p className={estilos.dato}>
            Si ya sabes tu carrera y tu ciclo, elígelos. También puedes completarlos después.
          </p>
          <CampoSelect
            etiqueta="Carrera"
            disabled={cargandoCarreras}
            error={errors.carreraId?.message}
            {...register('carreraId')}
          >
            {cargandoCarreras ? (
              <option value="">Cargando carreras…</option>
            ) : (
              <OpcionesCarrera carreras={carreras ?? []} />
            )}
          </CampoSelect>
          <CampoTexto
            etiqueta="Ciclo"
            ayuda="Del 1 al 12."
            inputMode="numeric"
            maxLength={2}
            className={estilos.campoCorto}
            error={errors.ciclo?.message}
            {...register('ciclo')}
          />
          {errorGeneral && <Aviso variante="error" titulo={errorGeneral} />}
          <BotonPrimario type="submit" cargando={cambio.isPending} textoCargando="Confirmando">
            Confirmar
          </BotonPrimario>
        </form>
      )}
    </HojaInferior>
  );
}
