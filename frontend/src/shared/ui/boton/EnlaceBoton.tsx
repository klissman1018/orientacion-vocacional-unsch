import { Link, type LinkProps } from 'react-router';
import estilos from './boton.module.css';

interface EnlaceBotonProps extends LinkProps {
  /** `sobreGuinda`: contorno blanco, para enlaces sobre las bandas guinda. */
  variante?: 'primario' | 'secundario' | 'sobreGuinda';
}

/** Un enlace de navegación con el aspecto de un botón (`<a href>` real, DESIGN.md §10). */
export function EnlaceBoton({ variante = 'secundario', className, ...resto }: EnlaceBotonProps) {
  return (
    <Link
      {...resto}
      className={[estilos.boton, estilos[variante], className ?? ''].filter(Boolean).join(' ')}
    />
  );
}
