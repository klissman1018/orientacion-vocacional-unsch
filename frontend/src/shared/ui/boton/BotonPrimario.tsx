import { BotonBase, type BotonProps } from './BotonBase';

/**
 * La acción principal: naranja, en MAYÚSCULAS y una sola por pantalla (DESIGN.md §2.2).
 * Si está deshabilitado, el texto debe explicar qué falta ("ELIGE AL MENOS UNA").
 */
export function BotonPrimario(props: BotonProps) {
  return <BotonBase variante="primario" {...props} />;
}
