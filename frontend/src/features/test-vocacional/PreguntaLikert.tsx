import { MensajeError } from '../../shared/ui/campos/MensajeError';
import estilos from './test-vocacional.module.css';

export interface PreguntaLikertProps {
  /** Id del `fieldset` (recibe el foco si falta responder). */
  id: string;
  numero: number;
  texto: string;
  escala: { valor: number; texto: string }[];
  valor: number | null;
  onResponder: (valor: number) => void;
  error?: string;
}

/**
 * Una actividad con su escala de 5 puntos: radios reales (flechas del teclado y lector de
 * pantalla), con el texto completo de cada opción a la vista y áreas táctiles de 44 px o más.
 */
export function PreguntaLikert({
  id,
  numero,
  texto,
  escala,
  valor,
  onResponder,
  error,
}: PreguntaLikertProps) {
  const idError = `${id}-error`;
  return (
    <fieldset
      id={id}
      tabIndex={-1}
      className={estilos.pregunta}
      data-error={error ? true : undefined}
      aria-describedby={error ? idError : undefined}
    >
      <legend className={estilos.enunciado}>
        <span className={estilos.numero}>{numero}.</span> {texto}
      </legend>
      <div className={estilos.escala}>
        {escala.map((opcion) => (
          <label
            key={opcion.valor}
            className={estilos.opcion}
            data-elegida={valor === opcion.valor || undefined}
          >
            <input
              type="radio"
              name={id}
              value={opcion.valor}
              checked={valor === opcion.valor}
              onChange={() => onResponder(opcion.valor)}
              className={estilos.radio}
            />
            <span className={estilos.punto} aria-hidden="true" />
            <span className={estilos.textoOpcion}>{opcion.texto}</span>
          </label>
        ))}
      </div>
      {error && <MensajeError id={idError}>{error}</MensajeError>}
    </fieldset>
  );
}
