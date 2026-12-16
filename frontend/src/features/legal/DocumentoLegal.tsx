import { useNavigate } from 'react-router';
import type { TipoDocumentoLegal } from '../../shared/http/tipos';
import { Aviso } from '../../shared/ui/Aviso';
import { ContenidoLegal } from './ContenidoLegal';
import { describirVersion, NOMBRE_DOCUMENTO, useVigentes } from './api';
import banda from '../../shared/ui/pantalla-banda.module.css';
import estilos from './legal.module.css';

/** `/legal/terminos` y `/legal/privacidad`: se leen siempre, incluso sin sesión (FR-008). */
export function DocumentoLegal({ tipo }: { tipo: TipoDocumentoLegal }) {
  const vigentes = useVigentes();
  const navigate = useNavigate();
  const documento = vigentes.data?.[tipo];

  const volver = () => {
    // Si se llegó desde un enlace externo no hay historial: se va a la bienvenida.
    if (window.history.state?.idx > 0) void navigate(-1);
    else void navigate('/');
  };

  const tituloFijo = tipo === 'terminos' ? 'Términos de uso' : 'Política de privacidad';

  return (
    <article className={`${banda.pantalla} ${banda.lectura}`} data-pantalla-completa>
      <div className={banda.banda}>
        <div className={banda.cabecera}>
          <button type="button" className={estilos.volver} onClick={volver}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M15 5l-7 7 7 7" />
            </svg>
            Volver
          </button>
          {(vigentes.isError || (vigentes.isSuccess && !documento)) && <h1>{tituloFijo}</h1>}
          {documento && (
            <header className={estilos.encabezado}>
              <h1>{documento.titulo}</h1>
              <p className={estilos.meta}>{describirVersion(documento)}</p>
            </header>
          )}
        </div>
      </div>

      <div className={banda.cuerpo}>
        {vigentes.isPending && (
          <Aviso variante="carga" titulo={`Cargando ${NOMBRE_DOCUMENTO[tipo]}…`} />
        )}

        {vigentes.isError && (
          <Aviso
            variante="error"
            titulo="No pudimos cargar el documento. Revisa tu internet e inténtalo otra vez."
            onReintentar={() => void vigentes.refetch()}
          />
        )}

        {vigentes.isSuccess && !documento && (
          <Aviso
            variante="vacio"
            titulo="Todavía no hay una versión publicada de este documento."
          />
        )}

        {documento && <ContenidoLegal markdown={documento.contenido} />}
      </div>
    </article>
  );
}
