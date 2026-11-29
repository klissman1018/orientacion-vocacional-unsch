import { BotonBase, type BotonProps } from './BotonBase';

/** Acción alternativa, neutra: blanca con borde y profundidad gris (DESIGN.md §5). */
export function BotonSecundario(props: BotonProps) {
  return <BotonBase variante="secundario" {...props} />;
}
