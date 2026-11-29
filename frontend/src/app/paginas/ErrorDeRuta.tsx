import { isRouteErrorResponse, useRouteError } from 'react-router';
import { Aviso } from '../../shared/ui/Aviso';
import { NoEncontrado } from './NoEncontrado';
import estilos from './paginas.module.css';

/**
 * Error al cargar una pantalla (por ejemplo, sin conexión al descargar una sección). Ofrece
 * "Reintentar" en lugar de una pantalla en blanco.
 */
export function ErrorDeRuta() {
  const error = useRouteError();
  if (isRouteErrorResponse(error) && error.status === 404) return <NoEncontrado />;

  return (
    <main className={estilos.centro}>
      <h1 className="solo-lector">No pudimos abrir esta pantalla</h1>
      <Aviso
        variante="error"
        titulo="No pudimos abrir esta pantalla. Revisa tu internet e inténtalo otra vez."
        onReintentar={() => window.location.reload()}
      />
    </main>
  );
}
