import { EnlaceBoton } from '../../shared/ui/boton/EnlaceBoton';
import { useResultadoTest } from './api';
import { nombresDelCodigo } from './dimensiones';
import estilos from './test-vocacional.module.css';

/**
 * Tarjeta del test en el inicio y en el perfil (US3): sin resultado invita a hacerlo; con
 * resultado muestra el código, "Ver resultado" y "Repetir". `banda`: sobre la banda guinda del
 * inicio (texto blanco y botón de contorno blanco); `panel`: panel plano claro (perfil).
 */
export function TarjetaTest({
  nivel = 2,
  variante = 'panel',
}: {
  nivel?: 2 | 3;
  variante?: 'banda' | 'panel';
}) {
  const resultado = useResultadoTest();
  const Titulo = nivel === 2 ? 'h2' : 'h3';
  const datos = resultado.data;
  const enBanda = variante === 'banda';

  return (
    <section
      className={enBanda ? estilos.tarjetaBanda : estilos.tarjetaTest}
      aria-labelledby="titulo-tarjeta-test"
    >
      <Titulo id="titulo-tarjeta-test" className={estilos.tituloSeccion}>
        {datos ? 'Tu test vocacional' : 'Descubre tus intereses'}
      </Titulo>
      {resultado.isPending ? (
        <p className={estilos.nota} aria-busy="true">
          Cargando…
        </p>
      ) : datos ? (
        <>
          <p className={estilos.resumenCodigo}>
            Tu código: <strong className={estilos.codigoPequeno}>{datos.codigo}</strong>
            <span className={estilos.nota}> ({nombresDelCodigo(datos.codigo)})</span>
          </p>
          <div className={estilos.acciones}>
            <EnlaceBoton to="/test" variante={enBanda ? 'sobreGuinda' : 'secundario'}>
              Repetir
            </EnlaceBoton>
            {/* En la banda del inicio el test va primero: "Ver resultado" es la acción naranja. */}
            <EnlaceBoton to="/test/resultado" variante={enBanda ? 'primario' : 'secundario'}>
              Ver resultado
            </EnlaceBoton>
          </div>
        </>
      ) : (
        <>
          <p className={estilos.nota}>
            Responde 42 actividades en unos 8 minutos y te mostramos carreras de la UNSCH que se
            parecen a lo que te gusta hacer.
          </p>
          {resultado.isError && (
            <p className={estilos.nota}>No pudimos ver si ya hiciste el test.</p>
          )}
          <EnlaceBoton to="/test" variante="primario">
            Hacer el test
          </EnlaceBoton>
        </>
      )}
    </section>
  );
}
