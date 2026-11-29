import { useState } from 'react';
import { REGLAS_CONTRASENA, validarContrasena } from '../../validacion/reglas';
import { CampoTexto, type CampoTextoProps } from './CampoTexto';
import estilos from './contrasena.module.css';

export interface CampoContrasenaProps extends Omit<
  CampoTextoProps,
  'type' | 'accesorio' | 'value'
> {
  value: string;
  /** Muestra la lista de reglas (en el registro y al elegir una contraseña nueva). */
  conReglas?: boolean;
}

function IconoOjo({ abierto }: { abierto: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={estilos.icono}>
      <path d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12z" />
      <circle cx="12" cy="12" r="3" />
      {!abierto && <path d="M4 4l16 16" />}
    </svg>
  );
}

/**
 * Contraseña con botón para mostrarla u ocultarla (`aria-pressed`) y la lista de reglas que se
 * marca mientras escribes, anunciada con `aria-live="polite"` (contracts/ui-rutas.md).
 */
export function CampoContrasena({
  value,
  conReglas = true,
  autoComplete = 'new-password',
  ...resto
}: CampoContrasenaProps) {
  const [visible, setVisible] = useState(false);
  const incumplidas = validarContrasena(value);

  return (
    <div className={estilos.contenedor}>
      <CampoTexto
        {...resto}
        value={value}
        type={visible ? 'text' : 'password'}
        autoComplete={autoComplete}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        accesorio={
          <button
            type="button"
            className={estilos.mostrar}
            aria-pressed={visible}
            aria-label="Mostrar contraseña"
            onClick={() => setVisible((v) => !v)}
          >
            <IconoOjo abierto={visible} />
          </button>
        }
      />
      {conReglas && (
        <ul className={estilos.reglas} aria-live="polite" aria-label="Reglas de la contraseña">
          {REGLAS_CONTRASENA.map(({ regla, texto }) => {
            const cumple = !incumplidas.includes(regla);
            return (
              <li key={regla} className={estilos.regla} data-cumple={cumple || undefined}>
                <span className={estilos.marca} aria-hidden="true">
                  <svg viewBox="0 0 24 24">
                    {cumple ? <path d="M6 12.5l4 4L18 8" /> : <circle cx="12" cy="12" r="3" />}
                  </svg>
                </span>
                {texto}
                <span className="solo-lector">{cumple ? ': cumplida' : ': pendiente'}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
