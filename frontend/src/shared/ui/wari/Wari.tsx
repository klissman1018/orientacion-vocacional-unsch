import estilos from './wari.module.css';

export type ExpresionWari = 'normal' | 'celebra';

export interface WariProps {
  /** `normal` explica o pregunta; `celebra` solo al completar una etapa (DESIGN.md §6). */
  expresion?: ExpresionWari;
  /** Ancho en px (62–84 en la burbuja). */
  tamano?: number;
  className?: string;
}

/**
 * Wari, la vicuña guía: SVG propio con chullo naranja, franja turquesa y pompón amarillo.
 * Aparece como máximo una vez por pantalla.
 */
export function Wari({ expresion = 'normal', tamano = 72, className }: WariProps) {
  const celebra = expresion === 'celebra';
  return (
    <svg
      role="img"
      aria-label="Wari, la vicuña guía"
      viewBox="0 0 100 112"
      width={tamano}
      height={(tamano * 112) / 100}
      className={[estilos.wari, celebra ? estilos.celebra : '', className ?? '']
        .filter(Boolean)
        .join(' ')}
      data-expresion={expresion}
    >
      {/* Cuello */}
      <path className={estilos.pelaje} d="M38 84 C38 96 36 104 34 112 H66 C64 104 62 96 62 84 Z" />
      <path
        className={estilos.pelajeClaro}
        d="M44 88 C44 98 43 105 42 112 H58 C57 105 56 98 56 88 Z"
      />

      {/* Orejas: asoman por el chullo */}
      <path className={estilos.pelajeOscuro} d="M27 40 L24 20 C30 22 35 30 37 38 Z" />
      <path className={estilos.pelajeClaro} d="M29 37 L27.5 25 C30.5 27 33 31 34 36 Z" />
      <path className={estilos.pelajeOscuro} d="M73 40 L76 20 C70 22 65 30 63 38 Z" />
      <path className={estilos.pelajeClaro} d="M71 37 L72.5 25 C69.5 27 67 31 66 36 Z" />

      {/* Cabeza y hocico */}
      <ellipse className={estilos.pelaje} cx="50" cy="62" rx="24" ry="27" />
      <ellipse className={estilos.pelajeClaro} cx="50" cy="77" rx="14.5" ry="11" />
      <ellipse className={estilos.mejilla} cx="34" cy="70" rx="4.5" ry="3" />
      <ellipse className={estilos.mejilla} cx="66" cy="70" rx="4.5" ry="3" />

      {/* Ojos */}
      {celebra ? (
        <g className={estilos.trazo}>
          <path d="M35.5 62 Q40 56 44.5 62" />
          <path d="M55.5 62 Q60 56 64.5 62" />
        </g>
      ) : (
        <g>
          <ellipse className={estilos.tinta} cx="40" cy="60" rx="3.6" ry="4.6" />
          <ellipse className={estilos.tinta} cx="60" cy="60" rx="3.6" ry="4.6" />
          <circle className={estilos.brillo} cx="41.2" cy="58.4" r="1.3" />
          <circle className={estilos.brillo} cx="61.2" cy="58.4" r="1.3" />
        </g>
      )}

      {/* Nariz y boca */}
      <ellipse className={estilos.tinta} cx="50" cy="72.5" rx="3.8" ry="2.4" />
      {celebra ? (
        <g>
          <path className={estilos.tinta} d="M43 78.5 Q50 90 57 78.5 Z" />
          <path className={estilos.lengua} d="M46.5 83.5 Q50 87.5 53.5 83.5 Q50 81.5 46.5 83.5 Z" />
        </g>
      ) : (
        <path className={estilos.trazo} d="M44.5 79 Q50 84 55.5 79" />
      )}

      {/* Chullo: copa naranja con su "profundidad" más oscura en el borde */}
      <path className={estilos.chulloBorde} d="M25 50 C24 28 37 17 50 17 C63 17 76 28 75 50 Z" />
      <path className={estilos.chullo} d="M25 47 C24 27 37 17 50 17 C63 17 76 27 75 47 Z" />
      {/* Franja turquesa con su patrón */}
      <path
        className={estilos.franja}
        d="M25.4 38 C41 34.5 59 34.5 74.6 38 L75 46 C59 42.5 41 42.5 25 46 Z"
      />
      <g className={estilos.patron}>
        <path d="M30 41.5 l2.5 -2.5 l2.5 2.5 l2.5 -2.5 l2.5 2.5" />
        <path d="M45 40.5 l2.5 -2.5 l2.5 2.5 l2.5 -2.5 l2.5 2.5" />
        <path d="M60 41.5 l2.5 -2.5 l2.5 2.5 l2.5 -2.5 l2.5 2.5" />
      </g>
      {/* Orejeras con borla */}
      <path className={estilos.chullo} d="M25 46 C22 55 23 63 26.5 68 L33.5 49 Z" />
      <path className={estilos.chullo} d="M75 46 C78 55 77 63 73.5 68 L66.5 49 Z" />
      <path className={estilos.cordon} d="M26.5 68 V75 M73.5 68 V75" />
      <circle className={estilos.pompon} cx="26.5" cy="77" r="2.8" />
      <circle className={estilos.pompon} cx="73.5" cy="77" r="2.8" />
      {/* Pompón */}
      <circle className={estilos.pompon} cx="50" cy="14" r="6.5" />

      {/* Confeti, solo al celebrar */}
      {celebra && (
        <g className={estilos.confeti} aria-hidden="true">
          <rect
            className={estilos.confetiTurquesa}
            x="8"
            y="22"
            width="5"
            height="9"
            rx="1.5"
            transform="rotate(-25 10 26)"
          />
          <rect
            className={estilos.confetiAmarillo}
            x="86"
            y="18"
            width="5"
            height="9"
            rx="1.5"
            transform="rotate(30 88 22)"
          />
          <rect
            className={estilos.confetiMorado}
            x="12"
            y="52"
            width="4.5"
            height="8"
            rx="1.5"
            transform="rotate(20 14 56)"
          />
          <rect
            className={estilos.confetiNaranja}
            x="84"
            y="50"
            width="4.5"
            height="8"
            rx="1.5"
            transform="rotate(-20 86 54)"
          />
          <circle className={estilos.confetiAmarillo} cx="18" cy="8" r="2.5" />
          <circle className={estilos.confetiTurquesa} cx="80" cy="6" r="2.5" />
        </g>
      )}
    </svg>
  );
}
