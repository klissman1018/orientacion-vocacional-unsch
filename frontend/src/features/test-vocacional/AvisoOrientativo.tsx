import estilos from './test-vocacional.module.css';

/** FR-016: siempre visible en la introducción y en el resultado. */
export function AvisoOrientativo() {
  return (
    <p className={estilos.orientativo}>
      <svg viewBox="0 0 24 24" aria-hidden="true" className={estilos.iconoOrientativo}>
        <circle cx="12" cy="12" r="9.5" />
        <path d="M12 11v5.5M12 7.5v.01" />
      </svg>
      <span>
        <strong>Este resultado es orientativo, no es un diagnóstico.</strong> Te ayuda a conocer tus
        intereses, pero la decisión de qué estudiar es tuya.
      </span>
    </p>
  );
}
