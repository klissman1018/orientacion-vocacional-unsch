import { EnlaceBoton } from '../../../shared/ui/boton/EnlaceBoton';
import { BurbujaWari } from '../../../shared/ui/wari/BurbujaWari';
import estilos from './registro.module.css';

/**
 * Aviso para menores de 14 (FR-005a): amable, sin culpas, y dejando claro que no se guardó
 * nada. Wari nunca se muestra triste (DESIGN.md §6).
 */
export function RegistroMenor() {
  return (
    <div className={estilos.menor}>
      <BurbujaWari como="h1" sinBurbuja>
        Para usar Ruta Wari necesitas tener al menos 14 años. ¡Te esperamos pronto!
      </BurbujaWari>
      <p className={estilos.ayuda}>
        No guardamos ninguno de los datos que escribiste. Mientras tanto, puedes conversar sobre lo
        que te gusta con tu familia o con tus profesores.
      </p>
      <div className={estilos.acciones}>
        <EnlaceBoton to="/" variante="primario" replace>
          Volver al inicio
        </EnlaceBoton>
      </div>
    </div>
  );
}
