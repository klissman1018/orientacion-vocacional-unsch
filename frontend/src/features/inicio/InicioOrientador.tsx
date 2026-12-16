import { useAuth } from '../../app/auth/contexto';
import { BurbujaWari } from '../../shared/ui/wari/BurbujaWari';
import banda from '../../shared/ui/pantalla-banda.module.css';
import estilos from './inicio.module.css';

/** `/orientador`: inicio del orientador (FR-020). Los reportes y mentorías llegan en F08 y F11. */
export function InicioOrientador() {
  const { usuario } = useAuth();
  const nombre = usuario?.nombres?.trim().split(/\s+/)[0];

  return (
    <div className={banda.pantalla} data-pantalla-completa>
      <div className={banda.banda}>
        <div className={banda.cabecera}>
          <BurbujaWari como="h1" sinBurbuja>
            {nombre ? `¡Hola, ${nombre}!` : '¡Hola!'}
          </BurbujaWari>
        </div>
      </div>

      <div className={banda.cuerpo}>
        <section className={estilos.pronto} aria-labelledby="titulo-pronto">
          <svg className={estilos.candado} viewBox="0 0 24 24" aria-hidden="true">
            <rect x="5" y="10.5" width="14" height="10" rx="3" />
            <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
          </svg>
          <div>
            <h2 id="titulo-pronto" className={estilos.tituloPronto}>
              Muy pronto: reportes y mentorías
            </h2>
            <p className={estilos.detalle}>
              Aquí verás cómo avanzan los postulantes y podrás ofrecer mentorías.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
