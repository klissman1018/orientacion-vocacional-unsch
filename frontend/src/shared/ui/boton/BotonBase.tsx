import type { ButtonHTMLAttributes, ReactNode } from 'react';
import estilos from './boton.module.css';

export interface BotonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  children: ReactNode;
  /** Muestra el indicador de carga, marca `aria-busy` e ignora los toques. */
  cargando?: boolean;
  /** Texto para lectores de pantalla mientras carga (por defecto, "Cargando"). */
  textoCargando?: string;
}

interface BotonBaseProps extends BotonProps {
  variante: 'primario' | 'secundario';
}

export function BotonBase({
  variante,
  children,
  cargando = false,
  textoCargando = 'Cargando',
  className,
  disabled,
  onClick,
  type = 'button',
  ...resto
}: BotonBaseProps) {
  return (
    <button
      {...resto}
      type={type}
      // Mientras carga sigue enfocable (para no perder el foco), pero no responde.
      disabled={disabled && !cargando}
      aria-busy={cargando || undefined}
      aria-disabled={cargando || undefined}
      onClick={cargando ? (evento) => evento.preventDefault() : onClick}
      className={[estilos.boton, estilos[variante], className ?? ''].filter(Boolean).join(' ')}
    >
      <span className={estilos.contenido}>{children}</span>
      {cargando && (
        <span className={estilos.indicador}>
          <svg className={estilos.giro} viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
          </svg>
          <span className="solo-lector">{textoCargando}</span>
        </span>
      )}
    </button>
  );
}
