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
  className?: string;
}

/** Wari a la izquierda y su burbuja con borde de 2 px y radio de 16 px. */
export function BurbujaWari({
  children,
  expresion = 'normal',
  tamanoWari = 72,
  como: Texto = 'p',
  className,
}: BurbujaWariProps) {
  return (
    <div className={[estilos.contenedor, className ?? ''].filter(Boolean).join(' ')}>
      <Wari expresion={expresion} tamano={tamanoWari} />
      <div className={estilos.burbuja}>
        <Texto className={estilos.texto}>{children}</Texto>
      </div>
    </div>
  );
}
