import type { Dimension } from './api';
import { DIMENSIONES, ORDEN_DIMENSIONES } from './dimensiones';
import estilos from './test-vocacional.module.css';

/**
 * Perfil de 6 dimensiones (0–100). Es una tabla real: el lector de pantalla la lee como 6 filas
 * (dimensión y valor) y la barra es solo la forma visual del mismo dato. Una serie, un tono;
 * el valor siempre escrito en texto, nunca solo con color.
 */
export function GraficoPerfil({
  puntajes,
  destacadas,
}: {
  puntajes: Record<Dimension, number>;
  /** Letras del código: sus filas van en negrita. */
  destacadas: string;
}) {
  return (
    <table className={estilos.grafico}>
      <caption className={estilos.leyendaGrafico}>Tus intereses, de 0 a 100</caption>
      <thead className={estilos.soloLector}>
        <tr>
          <th scope="col">Dimensión</th>
          <th scope="col">Puntaje</th>
        </tr>
      </thead>
      <tbody>
        {ORDEN_DIMENSIONES.map((d) => {
          const valor = puntajes[d];
          return (
            <tr key={d} data-destacada={destacadas.includes(d) || undefined}>
              <th scope="row" className={estilos.dimension}>
                <span className={estilos.letra} aria-hidden="true">
                  {d}
                </span>
                {DIMENSIONES[d].nombre}
              </th>
              <td className={estilos.celdaBarra}>
                <span className={estilos.pistaBarra} aria-hidden="true">
                  <span
                    className={estilos.barra}
                    style={{ transform: `scaleX(${Math.max(valor, 0) / 100})` }}
                  />
                </span>
                <span className={estilos.valor}>{valor}</span>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
