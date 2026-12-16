import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { mensajeDeError } from '../../shared/errores/mensajes';
import { ErrorApi } from '../../shared/http/problema';
import { Aviso } from '../../shared/ui/Aviso';
import { BarraPasos } from '../../shared/ui/BarraPasos';
import { BotonPrimario } from '../../shared/ui/boton/BotonPrimario';
import { BotonSecundario } from '../../shared/ui/boton/BotonSecundario';
import { BurbujaWari } from '../../shared/ui/wari/BurbujaWari';
import { CLAVE_CUESTIONARIO, type Cuestionario, useCuestionario, useEnviarRespuestas } from './api';
import { AvisoOrientativo } from './AvisoOrientativo';
import { PreguntaLikert } from './PreguntaLikert';
import {
  borrarRespuestas,
  cantidadRespondidas,
  faltantesDePagina,
  guardarRespuestas,
  indicesDePagina,
  leerRespuestas,
  paginaParaRetomar,
  type Respuestas,
  totalPaginas,
} from './respuestas';
import fotoIntro from '../../assets/fotos/grupo-estudio.webp';
import { Wari } from '../../shared/ui/wari/Wari';
import estilos from './test-vocacional.module.css';

/** `/test`: introducción y 42 actividades en 7 páginas de 6 (specs/003-test-riasec, US1). */
export function TestVocacional() {
  const cuestionario = useCuestionario();

  if (cuestionario.isPending) return <Aviso variante="carga" titulo="Preparando el test…" />;
  if (cuestionario.isError) {
    return (
      <Aviso
        variante="error"
        titulo="No pudimos cargar el test. Revisa tu internet e inténtalo otra vez."
        onReintentar={() => void cuestionario.refetch()}
      />
    );
  }
  // `key`: si cambia la versión, el formulario empieza de cero.
  return <FormularioTest key={cuestionario.data.version} cuestionario={cuestionario.data} />;
}

function FormularioTest({ cuestionario }: { cuestionario: Cuestionario }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const enviar = useEnviarRespuestas();
  const total = cuestionario.items.length;
  const paginas = totalPaginas(total);
  const [respuestas, setRespuestas] = useState<Respuestas>(() =>
    leerRespuestas(cuestionario.version, total),
  );
  const [pagina, setPagina] = useState<number | null>(null);
  const [faltantes, setFaltantes] = useState<number[]>([]);
  const titulo = useRef<HTMLHeadingElement>(null);
  const respondidas = cantidadRespondidas(respuestas);

  // Al cambiar de página: arriba y el foco en el título, para el lector de pantalla.
  useEffect(() => {
    if (pagina === null) return;
    window.scrollTo({ top: 0 });
    titulo.current?.focus();
  }, [pagina]);

  const responder = (indice: number, valor: number) => {
    const nuevas = respuestas.map((r, i) => (i === indice ? valor : r));
    setRespuestas(nuevas);
    guardarRespuestas(cuestionario.version, nuevas);
    setFaltantes((f) => f.filter((i) => i !== indice));
  };

  if (pagina === null) {
    return (
      <div className={estilos.introPantalla} data-pantalla-completa>
        <div className={estilos.fotoIntro}>
          <img
            src={fotoIntro}
            alt="Grupo de jóvenes estudiando con laptops alrededor de una mesa de madera"
            width={1600}
            height={1068}
          />
        </div>
        <div className={estilos.ladoIntro}>
          <div className={estilos.columnaIntro}>
            <BurbujaWari como="h1" sinBurbuja className={estilos.tituloIntro}>
              Descubramos qué te gusta hacer
            </BurbujaWari>
            <div className={estilos.intro}>
              <p>
                Vas a ver {total} actividades. Marca cuánto te gustaría hacer cada una.{' '}
                <strong>No importa si ya sabes hacerla o no:</strong> piensa solo en si te gustaría.
                No hay respuestas buenas ni malas. Te toma unos 8 minutos.
              </p>
              <p className={estilos.privacidad}>
                Guardamos tus respuestas y tu resultado para mostrarte carreras que se parecen a tus
                intereses. Solo tú los ves, guardamos solo el último y se borran si eliminas tu
                cuenta.
              </p>
            </div>
            <AvisoOrientativo />
            <BotonPrimario
              className={estilos.botonAuto}
              onClick={() => setPagina(paginaParaRetomar(respuestas))}
            >
              {respondidas > 0 ? `Continuar (${respondidas} de ${total})` : 'Empezar el test'}
            </BotonPrimario>
          </div>
        </div>
      </div>
    );
  }

  const indices = indicesDePagina(pagina, total);
  const esUltima = pagina === paginas - 1;

  const avanzar = () => {
    const sinResponder = faltantesDePagina(respuestas, pagina);
    if (sinResponder.length > 0) {
      setFaltantes(sinResponder);
      document.getElementById(`pregunta-${sinResponder[0]}`)?.focus();
      return;
    }
    setFaltantes([]);
    if (!esUltima) {
      setPagina(pagina + 1);
      return;
    }
    enviar.mutate(
      { version: cuestionario.version, respuestas: respuestas as number[] },
      {
        onSuccess: () => {
          borrarRespuestas();
          void navigate('/test/resultado', { replace: true });
        },
        onError: (error) => {
          if (error instanceof ErrorApi && error.code === 'version_cuestionario_desactualizada') {
            // Cambiaron las preguntas: se descartan las respuestas y se carga la versión nueva.
            borrarRespuestas();
            void queryClient.invalidateQueries({ queryKey: CLAVE_CUESTIONARIO });
          }
        },
      },
    );
  };

  return (
    <div className={estilos.pasoTest} data-pantalla-completa>
      <div className={estilos.bandaPaso}>
        <div className={estilos.cabeceraPaso}>
          <Wari tamano={64} className={estilos.wariPaso} />
          <div className={estilos.progresoPaso}>
            <h1 ref={titulo} tabIndex={-1} className={estilos.tituloPagina}>
              ¿Cuánto te gustaría…?
            </h1>
            <BarraPasos paso={pagina + 1} total={paginas} etiqueta="Avance del test" sobreGuinda />
            <p className={estilos.contador} aria-live="polite">
              {respondidas} de {total} respondidas
            </p>
          </div>
        </div>
      </div>

      <div className={estilos.cuerpoPaso}>
        <div className={estilos.preguntas}>
          {indices.map((indice) => (
            <PreguntaLikert
              key={cuestionario.items[indice]!.id}
              id={`pregunta-${indice}`}
              numero={indice + 1}
              texto={cuestionario.items[indice]!.texto}
              escala={cuestionario.escala}
              valor={respuestas[indice] ?? null}
              onResponder={(valor) => responder(indice, valor)}
              error={faltantes.includes(indice) ? 'Elige una opción para seguir.' : undefined}
            />
          ))}
        </div>

        {faltantes.length > 0 && (
          <p className={estilos.faltan} role="alert">
            {faltantes.length === 1
              ? 'Te falta responder 1 actividad de esta página.'
              : `Te faltan responder ${faltantes.length} actividades de esta página.`}
          </p>
        )}
        {enviar.isError && (
          <Aviso
            variante="error"
            titulo={mensajeDeError(enviar.error)}
            onReintentar={
              enviar.error instanceof ErrorApi && enviar.error.esTransitorio ? avanzar : undefined
            }
          />
        )}

        <div className={estilos.accionesPaso}>
          <BotonSecundario onClick={() => setPagina(pagina === 0 ? null : pagina - 1)}>
            Atrás
          </BotonSecundario>
          <BotonPrimario onClick={avanzar} cargando={enviar.isPending}>
            {esUltima ? 'Ver mi resultado' : 'Siguiente'}
          </BotonPrimario>
        </div>
      </div>
    </div>
  );
}
