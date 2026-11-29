import { type ReactNode, useId } from 'react';
import estilos from './opcion-tarjeta.module.css';

export interface OpcionTarjetaProps {
  /** `name` compartido por las opciones del mismo grupo. */
  nombre: string;
  valor: string;
  elegida: boolean;
  onElegir: (valor: string) => void;
  titulo: string;
  descripcion?: string;
  /** Icono decorativo a la izquierda (SVG de trazo). */
  icono?: ReactNode;
}

/**
 * Opción única (radio real: flechas del teclado y lector de pantalla gratis). Envuélvela en
 * `<fieldset>` con `<legend>`. La elegida cambia fondo, borde e icono, no solo el color.
 */
export function OpcionTarjeta({
  nombre,
  valor,
  elegida,
  onElegir,
  titulo,
  descripcion,
  icono,
}: OpcionTarjetaProps) {
  const id = useId();
  return (
    <label htmlFor={id} className={estilos.opcion} data-elegida={elegida || undefined}>
      <input
        id={id}
        type="radio"
        name={nombre}
        value={valor}
        checked={elegida}
        onChange={() => onElegir(valor)}
        aria-describedby={descripcion ? `${id}-descripcion` : undefined}
        className={estilos.radio}
      />
      {icono && (
        <span className={estilos.icono} aria-hidden="true">
          {icono}
        </span>
      )}
      <span className={estilos.textos}>
        <span className={estilos.titulo}>{titulo}</span>
        {descripcion && (
          <span id={`${id}-descripcion`} className={estilos.descripcion}>
            {descripcion}
          </span>
        )}
      </span>
      <span className={estilos.indicador} aria-hidden="true">
        <svg viewBox="0 0 24 24">
          <path d="M6 12.5l4 4L18 8" />
        </svg>
      </span>
    </label>
  );
}
