import { type InputHTMLAttributes, type ReactNode, type Ref, useId } from 'react';
import estilos from './campos.module.css';
import { MensajeError } from './MensajeError';

export interface CasillaProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id' | 'type'> {
  /** Texto de la casilla; puede incluir enlaces (por ejemplo, a los términos). */
  children: ReactNode;
  error?: string;
  ref?: Ref<HTMLInputElement>;
}

/** Casilla real (`<input type="checkbox">`) con toda la fila tocable. Nunca viene marcada. */
export function Casilla({ children, error, className, ref, ...resto }: CasillaProps) {
  const id = useId();
  const idError = `${id}-error`;

  return (
    <div className={[estilos.casilla, className ?? ''].filter(Boolean).join(' ')}>
      <label htmlFor={id} className={estilos.filaCasilla}>
        <span className={estilos.control}>
          <input
            {...resto}
            ref={ref}
            id={id}
            type="checkbox"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? idError : undefined}
            className={estilos.cuadro}
          />
          <svg className={estilos.marca} viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        </span>
        <span className={estilos.textoCasilla}>{children}</span>
      </label>
      {error && <MensajeError id={idError}>{error}</MensajeError>}
    </div>
  );
}
