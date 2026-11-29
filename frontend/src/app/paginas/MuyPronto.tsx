import { EnlaceBoton } from '../../shared/ui/boton/EnlaceBoton';
import estilos from './paginas.module.css';

export interface MuyProntoProps {
  titulo: string;
  detalle: string;
  /** Adónde lleva el botón para volver (por defecto, `/`). */
  volver?: string;
}

/**
 * Pantalla provisional de una sección que llega con otra historia (por ejemplo, `/perfil` con
 * US4). La ruta ya existe y está protegida por rol, así que los enlaces no llevan a un 404.
 */
export function MuyPronto({ titulo, detalle, volver = '/' }: MuyProntoProps) {
  return (
    <div className={estilos.pagina}>
      <div className={estilos.textos}>
        <h1>{titulo}</h1>
        <p className={estilos.detalle}>{detalle}</p>
      </div>
      <EnlaceBoton to={volver}>Volver al inicio</EnlaceBoton>
    </div>
  );
}
