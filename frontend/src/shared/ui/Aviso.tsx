import type { ReactNode } from 'react';
import { BotonSecundario } from './boton/BotonSecundario';
import estilos from './aviso.module.css';

export type VarianteAviso = 'carga' | 'error' | 'vacio' | 'exito';

export interface AvisoProps {
  variante: VarianteAviso;
  /** Frase principal: qué pasa y, si es un error, qué hacer. */
  titulo: string;
  children?: ReactNode;
  /** En `error`, muestra el botón "Reintentar". */
  onReintentar?: () => void;
  /** Acción opcional en `vacio` o `exito` (por ejemplo, un enlace para empezar). */
  accion?: ReactNode;
}

const ROL: Record<VarianteAviso, 'status' | 'alert'> = {
  carga: 'status',
  error: 'alert',
  vacio: 'status',
  exito: 'status',
};

function Icono({ variante }: { variante: VarianteAviso }) {
  if (variante === 'carga') {
    return (
      <svg className={`${estilos.icono} ${estilos.giro}`} viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
      </svg>
    );
  }
  const trazos: Record<Exclude<VarianteAviso, 'carga'>, ReactNode> = {
    error: (
      <>
        <circle cx="12" cy="12" r="9.5" />
        <path d="M12 7.5v5.5M12 16.5v.01" />
      </>
    ),
    vacio: (
      <>
        <path d="M4 13.5 6.5 5h11L20 13.5V19H4z" />
        <path d="M4 13.5h5l1 2.5h4l1-2.5h5" />
      </>
    ),
    exito: (
      <>
        <circle cx="12" cy="12" r="9.5" />
        <path d="m7.5 12.5 3 3 6-6.5" />
      </>
    ),
  };
  return (
    <svg className={estilos.icono} viewBox="0 0 24 24" aria-hidden="true">
      {trazos[variante]}
    </svg>
  );
}

/**
 * Estados de una pantalla con datos remotos (FR-036): carga, error con "Reintentar", vacío y
 * éxito. No usa solo el color: cada variante tiene su icono y su texto.
 */
export function Aviso({ variante, titulo, children, onReintentar, accion }: AvisoProps) {
  return (
    <div
      role={ROL[variante]}
      aria-live={variante === 'error' ? 'assertive' : 'polite'}
      aria-busy={variante === 'carga' || undefined}
      className={`${estilos.aviso} ${estilos[variante]}`}
    >
      <Icono variante={variante} />
      <div className={estilos.cuerpo}>
        <p className={estilos.titulo}>{titulo}</p>
        {children && <div className={estilos.detalle}>{children}</div>}
        {variante === 'error' && onReintentar && (
          <BotonSecundario onClick={onReintentar} className={estilos.accion}>
            Reintentar
          </BotonSecundario>
        )}
        {accion && <div className={estilos.accion}>{accion}</div>}
      </div>
    </div>
  );
}
