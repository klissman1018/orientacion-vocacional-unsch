import type { FormEventHandler, ReactNode } from 'react';
import { Aviso } from '../../shared/ui/Aviso';
import { BotonPrimario } from '../../shared/ui/boton/BotonPrimario';
import estilos from './perfil.module.css';

export interface SeccionPerfilProps {
  /** `id` de la sección: los enlaces de "Te falta" llevan aquí. */
  id: string;
  titulo: string;
  /** Lo que aún falta en esta sección (vacío = completa). */
  pendientes: number;
  onGuardar: FormEventHandler<HTMLFormElement>;
  guardando: boolean;
  /** Recién guardada y sin cambios desde entonces. */
  guardada: boolean;
  /** Error que no es de un campo (red, servidor). */
  errorGeneral?: string | null;
  onReintentar?: () => void;
  children: ReactNode;
}

/**
 * Una sección del perfil con su propio "Guardar" (guardado por partes, FR-024). Como en la maqueta
 * aprobada, "Guardar" es naranja: cada sección es un formulario con su propia acción principal.
 */
export function SeccionPerfil({
  id,
  titulo,
  pendientes,
  onGuardar,
  guardando,
  guardada,
  errorGeneral,
  onReintentar,
  children,
}: SeccionPerfilProps) {
  const idTitulo = `${id}-titulo`;
  const completa = pendientes === 0;

  return (
    <section id={id} className={estilos.seccion} aria-labelledby={idTitulo}>
      <form className={estilos.formulario} onSubmit={onGuardar} noValidate>
        <header className={estilos.cabeceraSeccion}>
          <h2 id={idTitulo} className={estilos.tituloSeccion} tabIndex={-1}>
            {titulo}
          </h2>
          <span className={estilos.estado} data-completa={completa || undefined}>
            {completa ? (
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="m6 12.5 4 4L18 8" />
              </svg>
            ) : null}
            {completa ? 'Completo' : 'Falta algo'}
          </span>
        </header>

        <div className={estilos.campos}>{children}</div>

        {errorGeneral && (
          <Aviso variante="error" titulo={errorGeneral} onReintentar={onReintentar} />
        )}

        <div className={estilos.pie}>
          <p className={estilos.guardado} role="status" data-visible={guardada || undefined}>
            {guardada && (
              <>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="m6 12.5 4 4L18 8" />
                </svg>
                Guardado
              </>
            )}
          </p>
          <BotonPrimario
            type="submit"
            cargando={guardando}
            textoCargando={`Guardando ${titulo.toLowerCase()}`}
            className={estilos.botonGuardar}
          >
            Guardar
          </BotonPrimario>
        </div>
      </form>
    </section>
  );
}
