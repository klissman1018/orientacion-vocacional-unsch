import { Aviso } from '../../shared/ui/Aviso';
import estilos from './paginas.module.css';

/** Mientras se recupera la sesión o se descarga una sección de la app. */
export function PantallaCarga() {
  return (
    <div className={estilos.centro}>
      <Aviso variante="carga" titulo="Cargando…" />
    </div>
  );
}
