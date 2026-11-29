import { type ReactNode, type Ref, type SelectHTMLAttributes, useId } from 'react';
import estilos from './campos.module.css';
import { MensajeError } from './MensajeError';

export interface CampoSelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'id'> {
  etiqueta: string;
  error?: string;
  ayuda?: string;
  /** `<option>` del selector. */
  children: ReactNode;
  ref?: Ref<HTMLSelectElement>;
}

/** Selector nativo (teclado, lector de pantalla y rueda del celular gratis) con el estilo de los campos. */
export function CampoSelect({
  etiqueta,
  error,
  ayuda,
  className,
  ref,
  children,
  ...resto
}: CampoSelectProps) {
  const id = useId();
  const idAyuda = `${id}-ayuda`;
  const idError = `${id}-error`;
  const descripcion = [ayuda ? idAyuda : '', error ? idError : ''].filter(Boolean).join(' ');

  return (
    <div className={[estilos.campo, className ?? ''].filter(Boolean).join(' ')}>
      <label htmlFor={id} className={estilos.etiqueta}>
        {etiqueta}
      </label>
      {ayuda && (
        <p id={idAyuda} className={estilos.ayuda}>
          {ayuda}
        </p>
      )}
      <div className={estilos.envoltura}>
        <select
          {...resto}
          ref={ref}
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={descripcion || undefined}
          className={`${estilos.entrada} ${estilos.selector}`}
        >
          {children}
        </select>
        <svg className={estilos.flecha} viewBox="0 0 24 24" aria-hidden="true">
          <path d="m7 10 5 5 5-5" />
        </svg>
      </div>
      {error && <MensajeError id={idError}>{error}</MensajeError>}
    </div>
  );
}
