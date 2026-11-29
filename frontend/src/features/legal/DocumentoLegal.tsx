import { useNavigate } from 'react-router';
import type { TipoDocumentoLegal } from '../../shared/http/tipos';
import { Aviso } from '../../shared/ui/Aviso';
import { ContenidoLegal } from './ContenidoLegal';
import { describirVersion, NOMBRE_DOCUMENTO, useVigentes } from './api';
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

  return (
    <article className={estilos.pagina}>
      <button type="button" className={estilos.volver} onClick={volver}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M15 5l-7 7 7 7" />
        </svg>
        Volver
      </button>

      {vigentes.isPending && (
        <Aviso variante="carga" titulo={`Cargando ${NOMBRE_DOCUMENTO[tipo]}…`} />
      )}

      {vigentes.isError && (
        <>
          <h1>{tipo === 'terminos' ? 'Términos de uso' : 'Política de privacidad'}</h1>
          <Aviso
            variante="error"
            titulo="No pudimos cargar el documento. Revisa tu internet e inténtalo otra vez."
            onReintentar={() => void vigentes.refetch()}
          />
        </>
      )}

      {vigentes.isSuccess && !documento && (
        <>
          <h1>{tipo === 'terminos' ? 'Términos de uso' : 'Política de privacidad'}</h1>
          <Aviso
            variante="vacio"
            titulo="Todavía no hay una versión publicada de este documento."
          />
        </>
      )}

      {documento && (
        <>
          <header>
            <h1>{documento.titulo}</h1>
            <p className={estilos.meta}>{describirVersion(documento)}</p>
          </header>
          <ContenidoLegal markdown={documento.contenido} />
        </>
      )}
    </article>
  );
}
