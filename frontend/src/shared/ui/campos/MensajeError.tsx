import estilos from './campos.module.css';

/** Error de un campo: `role="alert"` para que se anuncie al aparecer. */
export function MensajeError({ id, children }: { id: string; children: string }) {
  return (
    <p id={id} role="alert" className={estilos.error}>
      <svg className={estilos.iconoError} viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9.5" />
        <path d="M12 7.5v5.5M12 16.5v.01" />
      </svg>
      {children}
    </p>
  );
}
