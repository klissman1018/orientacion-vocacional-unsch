import type { NombreEntorno } from '../config/entorno';
import estilos from './aviso-staging.module.css';

export interface AvisoStagingProps {
  entorno: NombreEntorno;
}

/**
 * Franja visible en staging (FR-018): nadie debe confundir el entorno de pruebas con el real.
 * Va al inicio del documento, en el flujo normal (no es `fixed`), así que no tapa la navegación.
 * No se muestra en producción ni en local.
 */
export function AvisoStaging({ entorno }: AvisoStagingProps) {
  if (entorno !== 'staging') return null;
  return (
    <div role="status" className={estilos.aviso}>
      <svg className={estilos.icono} viewBox="0 0 24 24" aria-hidden="true">
        <path d="M9 3h6M10 3v6.5L4.8 18.2A1.8 1.8 0 0 0 6.3 21h11.4a1.8 1.8 0 0 0 1.5-2.8L14 9.5V3" />
        <path d="M7.5 15h9" />
      </svg>
      <p className={estilos.texto}>Entorno de pruebas: los datos no son reales</p>
    </div>
  );
}
