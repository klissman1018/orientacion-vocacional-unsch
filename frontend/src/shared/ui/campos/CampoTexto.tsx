import { type InputHTMLAttributes, type ReactNode, type Ref, useId } from 'react';
import estilos from './campos.module.css';
import { MensajeError } from './MensajeError';

export interface CampoTextoProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  etiqueta: string;
  /** Mensaje de error ya traducido; si existe, el campo queda `aria-invalid`. */
  error?: string;
  /** Ayuda breve bajo la etiqueta. */
  ayuda?: string;
  /** Contenido dentro del campo, a la derecha (por ejemplo, el botón de mostrar contraseña). */
  accesorio?: ReactNode;
  ref?: Ref<HTMLInputElement>;
}

/** Campo con `label` asociado; el error se describe con `aria-describedby` y `role="alert"`. */
export function CampoTexto({
  etiqueta,
  error,
  ayuda,
  accesorio,
  className,
  ref,
  type = 'text',
  ...resto
}: CampoTextoProps) {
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
        <input
          {...resto}
          ref={ref}
          id={id}
          type={type}
          aria-invalid={error ? true : undefined}
          aria-describedby={descripcion || undefined}
          className={[estilos.entrada, accesorio ? estilos.conBoton : ''].filter(Boolean).join(' ')}
        />
        {accesorio}
      </div>
      {error && <MensajeError id={idError}>{error}</MensajeError>}
    </div>
  );
}
