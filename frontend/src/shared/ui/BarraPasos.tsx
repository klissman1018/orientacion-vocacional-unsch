import estilos from './barra-pasos.module.css';

export interface BarraPasosProps {
  paso: number;
  total?: number;
  /** Nombre accesible de la barra (por ejemplo, "Avance del registro"). */
  etiqueta?: string;
  /** Sobre una banda guinda: barra arriba, texto blanco debajo y relleno naranja. */
  sobreGuinda?: boolean;
}

/** "PASO n DE 3" y barra turquesa con `role="progressbar"` (DESIGN.md §5 y §10). */
export function BarraPasos({
  paso,
  total = 3,
  etiqueta = 'Avance del registro',
  sobreGuinda = false,
}: BarraPasosProps) {
  const actual = Math.min(Math.max(paso, 1), total);
  return (
    <div
      className={[estilos.barraPasos, sobreGuinda ? estilos.sobreGuinda : '']
        .filter(Boolean)
        .join(' ')}
    >
      <p className={estilos.texto} aria-hidden="true">
        Paso {actual} de {total}
      </p>
      <div
        role="progressbar"
        aria-label={etiqueta}
        aria-valuemin={1}
        aria-valuemax={total}
        aria-valuenow={actual}
        aria-valuetext={`Paso ${actual} de ${total}`}
        className={estilos.pista}
      >
        {/* Se anima con transform (scaleX), no con width, para no recalcular el layout. */}
        <span className={estilos.relleno} style={{ transform: `scaleX(${actual / total})` }} />
      </div>
    </div>
  );
}
