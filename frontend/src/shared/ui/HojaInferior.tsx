import { type ReactNode, useEffect, useId, useRef } from 'react';
import estilos from './hoja-inferior.module.css';

export interface HojaInferiorProps {
  abierta: boolean;
  onCerrar: () => void;
  titulo: string;
  children: ReactNode;
  /**
   * Para textos largos que se desplazan (por ejemplo, un documento legal): con este nombre, el
   * cuerpo es una región enfocable, así se puede desplazar con el teclado (WCAG 2.1.1).
   */
  nombreRegion?: string;
}

/**
 * Hoja inferior accesible: un `<dialog>` modal nativo (foco atrapado, Esc para cerrar y el resto
 * de la página inerte), que sube desde abajo como en el celular. Tocar fuera la cierra.
 */
export function HojaInferior({
  abierta,
  onCerrar,
  titulo,
  children,
  nombreRegion,
}: HojaInferiorProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const idTitulo = useId();

  useEffect(() => {
    const dialogo = ref.current;
    if (!dialogo) return;
    if (abierta && !dialogo.open) {
      // jsdom (pruebas) no implementa showModal.
      if (typeof dialogo.showModal === 'function') dialogo.showModal();
      else dialogo.setAttribute('open', '');
    } else if (!abierta && dialogo.open) {
      if (typeof dialogo.close === 'function') dialogo.close();
      else dialogo.removeAttribute('open');
    }
  }, [abierta]);

  return (
    <dialog
      ref={ref}
      className={estilos.hoja}
      aria-labelledby={idTitulo}
      onClose={onCerrar}
      onClick={(evento) => {
        // El clic en el fondo oscuro llega al propio <dialog>.
        if (evento.target === evento.currentTarget) onCerrar();
      }}
    >
      <div className={estilos.contenedor}>
        <span className={estilos.asa} aria-hidden="true" />
        <header className={estilos.cabecera}>
          <h2 id={idTitulo} className={estilos.titulo}>
            {titulo}
          </h2>
          <button type="button" className={estilos.cerrar} onClick={onCerrar}>
            Cerrar
          </button>
        </header>
        {nombreRegion ? (
          <div className={estilos.cuerpo} role="region" aria-label={nombreRegion} tabIndex={0}>
            {children}
          </div>
        ) : (
          <div className={estilos.cuerpo}>{children}</div>
        )}
      </div>
    </dialog>
  );
}
