import { Aviso } from '../../shared/ui/Aviso';
import { EnlaceBoton } from '../../shared/ui/boton/EnlaceBoton';
import { BurbujaWari } from '../../shared/ui/wari/BurbujaWari';
import { type Dimension, type ResultadoTest as Resultado, useResultadoTest } from './api';
import { AvisoOrientativo } from './AvisoOrientativo';
import { DIMENSIONES, nombresDelCodigo } from './dimensiones';
import { GraficoPerfil } from './GraficoPerfil';
import estilos from './test-vocacional.module.css';

/** `/test/resultado`: código, perfil y carreras sugeridas (specs/003-test-riasec, US2). */
export function ResultadoTest() {
  const resultado = useResultadoTest();

  if (resultado.isPending) return <Aviso variante="carga" titulo="Cargando tu resultado…" />;
  if (resultado.isError) {
    return (
      <Aviso
        variante="error"
        titulo="No pudimos cargar tu resultado. Revisa tu internet e inténtalo otra vez."
        onReintentar={() => void resultado.refetch()}
      />
    );
  }
  if (!resultado.data) {
    return (
      <Aviso
        variante="vacio"
        titulo="Todavía no hiciste el test vocacional."
        accion={
          <EnlaceBoton to="/test" variante="primario">
            Hacer el test
          </EnlaceBoton>
        }
      />
    );
  }
  return <VistaResultado resultado={resultado.data} />;
}

const FORMATO_FECHA = new Intl.DateTimeFormat('es-PE', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'America/Lima',
});

function VistaResultado({ resultado }: { resultado: Resultado }) {
  const { codigo, empates, pocoDiferenciado, puntajes, carreras } = resultado;
  const letras = [...codigo] as Dimension[];

  return (
    <div className={estilos.resultado} data-pantalla-completa>
      <div className={estilos.bandaResultado}>
        <div className={estilos.cabeceraResultado}>
          <BurbujaWari como="h1" expresion="celebra" sinBurbuja className={estilos.tituloResultado}>
            ¡Listo! Este es tu perfil de intereses
          </BurbujaWari>
        </div>
      </div>

      <div className={estilos.cuerpoResultado}>
        <div className={estilos.filaResultado}>
          <section className={estilos.tarjetaCodigo} aria-labelledby="titulo-codigo">
            <h2 id="titulo-codigo" className={estilos.etiqueta}>
              Tu código
            </h2>
            <p className={estilos.codigo} aria-label={`${codigo}: ${nombresDelCodigo(codigo)}`}>
              {codigo}
            </p>
            <ul className={estilos.letras}>
              {letras.map((letra) => (
                <li key={letra}>
                  <strong>
                    {letra} · {DIMENSIONES[letra].nombre}.
                  </strong>{' '}
                  {DIMENSIONES[letra].descripcion}
                </li>
              ))}
            </ul>
            {empates.length > 0 && (
              <p className={estilos.nota}>
                Tienes el mismo puntaje en {nombresDelCodigo(empates.join(''))}. Las ordenamos de
                una forma fija, así que tu código podría leerse en otro orden.
              </p>
            )}
            <p className={estilos.fecha}>
              Hiciste el test el {FORMATO_FECHA.format(new Date(resultado.completadoEn))}.
            </p>
          </section>

          <section className={estilos.tarjeta} aria-labelledby="titulo-perfil">
            <h2 id="titulo-perfil" className={estilos.tituloSeccion}>
              Tu perfil
            </h2>
            <GraficoPerfil puntajes={puntajes} destacadas={codigo} />
          </section>
        </div>

        <section className={estilos.tarjeta} aria-labelledby="titulo-carreras">
          <h2 id="titulo-carreras" className={estilos.tituloSeccion}>
            Carreras que se parecen a tus intereses
          </h2>
          {pocoDiferenciado ? (
            <p className={estilos.nota}>
              Tus intereses están muy parejos: te gustan muchas cosas por igual. Por eso no te
              sugerimos carreras todavía. Puedes repetir el test con calma o conversar con el equipo
              de orientación.
            </p>
          ) : carreras.length > 0 ? (
            <>
              <ol className={estilos.carreras}>
                {carreras.map((carrera) => (
                  <li key={carrera.id}>
                    <span>{carrera.nombre}</span>
                    <span className={estilos.chipCodigo} aria-label={`código ${carrera.codigo}`}>
                      {carrera.codigo}
                    </span>
                  </li>
                ))}
              </ol>
              <p className={estilos.nota}>
                Las ordenamos según cuánto se parece el perfil de cada carrera al tuyo. El perfil de
                cada carrera es una aproximación nuestra.
              </p>
            </>
          ) : (
            <p className={estilos.nota}>No encontramos carreras con un perfil parecido al tuyo.</p>
          )}
        </section>

        <AvisoOrientativo />

        <div className={estilos.accionesResultado}>
          <EnlaceBoton to="/test">Repetir el test</EnlaceBoton>
          <EnlaceBoton to="/inicio" variante="primario">
            Volver al inicio
          </EnlaceBoton>
        </div>
      </div>
    </div>
  );
}
