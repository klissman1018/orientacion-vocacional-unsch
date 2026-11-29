import estilos from './paginador.module.css';

export interface PaginadorProps {
  pagina: number;
  /** Total de elementos (no de páginas). */
  total: number;
  tamano: number;
  onCambiar: (pagina: number) => void;
  /** Mientras llega la página siguiente, los botones no responden. */
  cargando?: boolean;
}

function Flecha({ hacia }: { hacia: 'izquierda' | 'derecha' }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={estilos.flecha}>
      <path d={hacia === 'izquierda' ? 'm14.5 6-6 6 6 6' : 'm9.5 6 6 6-6 6'} />
    </svg>
  );
}

/**
 * Paginación con anterior y siguiente, "Página n de m" y áreas táctiles de 44 px o más. El cambio
 * de página se anuncia con `aria-live`.
 */
export function Paginador({ pagina, total, tamano, onCambiar, cargando = false }: PaginadorProps) {
  const paginas = Math.max(1, Math.ceil(total / tamano));
  if (total <= tamano && pagina === 1) return null;

  return (
    <nav className={estilos.paginador} aria-label="Paginación">
      <button
        type="button"
        className={estilos.boton}
        onClick={() => onCambiar(pagina - 1)}
        disabled={pagina <= 1 || cargando}
        aria-label="Página anterior"
      >
        <Flecha hacia="izquierda" />
        <span className={estilos.textoBoton} aria-hidden="true">
          Anterior
        </span>
      </button>
      <p className={estilos.posicion} aria-live="polite">
        Página {pagina} de {paginas}
      </p>
      <button
        type="button"
        className={estilos.boton}
        onClick={() => onCambiar(pagina + 1)}
        disabled={pagina >= paginas || cargando}
        aria-label="Página siguiente"
      >
        <span className={estilos.textoBoton} aria-hidden="true">
          Siguiente
        </span>
        <Flecha hacia="derecha" />
      </button>
    </nav>
  );
}
