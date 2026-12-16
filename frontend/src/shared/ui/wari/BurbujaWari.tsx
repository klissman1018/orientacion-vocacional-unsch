import type { ReactNode } from 'react';
import { type ExpresionWari, Wari } from './Wari';
import estilos from './burbuja.module.css';

export interface BurbujaWariProps {
  /** Lo que dice Wari: frases cortas, en primera persona del plural (DESIGN.md §6). */
  children: ReactNode;
  expresion?: ExpresionWari;
  /** Ancho de Wari en px (62–84). */
  tamanoWari?: number;
  /** Elemento del texto; usa `h1` cuando la frase de Wari es el título de la pantalla. */
  como?: 'p' | 'h1' | 'h2';
  /**
   * Rediseño guinda: Wari junto al texto, sin burbuja, con el texto como título grande. Se usa
   * en las pantallas ya migradas (registro); las demás siguen con la burbuja.
   */
  sinBurbuja?: boolean;
  className?: string;
}

/** Wari a la izquierda y su burbuja con borde de 2 px y radio de 16 px. */
export function BurbujaWari({
  children,
  expresion = 'normal',
  tamanoWari,
  como: Texto = 'p',
  sinBurbuja = false,
  className,
}: BurbujaWariProps) {
  if (sinBurbuja) {
    return (
      <div className={[estilos.encabezado, className ?? ''].filter(Boolean).join(' ')}>
        <Wari expresion={expresion} tamano={tamanoWari ?? 82} className={estilos.wariTitulo} />
        <Texto className={estilos.titulo}>{children}</Texto>
      </div>
    );
  }

  return (
    <div className={[estilos.contenedor, className ?? ''].filter(Boolean).join(' ')}>
      <Wari expresion={expresion} tamano={tamanoWari ?? 72} />
      <div className={estilos.burbuja}>
        <Texto className={estilos.texto}>{children}</Texto>
      </div>
    </div>
  );
}
