import { BotonBase, type BotonProps } from './BotonBase';

/** Acción alternativa: blanca con contorno y texto guinda (DESIGN.md §15). */
export function BotonSecundario(props: BotonProps) {
  return <BotonBase variante="secundario" {...props} />;
}
