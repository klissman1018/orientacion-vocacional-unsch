import { useNavigate } from 'react-router';
import { BotonPrimario } from '../../../shared/ui/boton/BotonPrimario';
import { OpcionTarjeta } from '../../../shared/ui/OpcionTarjeta';
import { BurbujaWari } from '../../../shared/ui/wari/BurbujaWari';
import type { RolRegistro } from './borrador';
import { useRegistro } from './contexto';
import estilos from './registro.module.css';

const ICONO_POSTULANTE = (
  <svg viewBox="0 0 24 24">
    <path
      d="M7 8V6.5a5 5 0 0 1 10 0V8"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
    />
    <rect
      x="4.5"
      y="8"
      width="15"
      height="12.5"
      rx="3.5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
    />
    <path d="M9 13h6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
  </svg>
);

const ICONO_ESTUDIANTE = (
  <svg viewBox="0 0 24 24">
    <path
      d="M2.5 9.5 12 5l9.5 4.5L12 14z"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinejoin="round"
    />
    <path
      d="M6.5 11.5v4.5c1.5 1.6 3.4 2.4 5.5 2.4s4-.8 5.5-2.4v-4.5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
    />
  </svg>
);

/** Paso 1 de 3: postulante o estudiante (US1). Una decisión por pantalla (DESIGN.md §11). */
export function PasoRol() {
  const { borrador, actualizar } = useRegistro();
  const navigate = useNavigate();
  const rol = borrador.rol;

  const elegir = (valor: string) => actualizar({ rol: valor as RolRegistro });

  return (
    <div className={estilos.paso}>
      <BurbujaWari como="h1" sinBurbuja>
        ¿Cómo te describes mejor?
      </BurbujaWari>

      <fieldset className={estilos.opciones}>
        <legend className="solo-lector">Elige tu situación</legend>
        <OpcionTarjeta
          nombre="rol"
          valor="postulante"
          elegida={rol === 'postulante'}
          onElegir={elegir}
          titulo="Estoy por postular"
          descripcion="Aún no ingreso a la universidad"
          icono={ICONO_POSTULANTE}
        />
        <OpcionTarjeta
          nombre="rol"
          valor="estudiante"
          elegida={rol === 'estudiante'}
          onElegir={elegir}
          titulo="Ya estudio en la universidad"
          descripcion="Estoy matriculado en la UNSCH"
          icono={ICONO_ESTUDIANTE}
        />
      </fieldset>

      <div className={estilos.acciones}>
        <BotonPrimario disabled={!rol} onClick={() => navigate('/registro/cuenta')}>
          {rol ? 'Continuar' : 'Elige una opción'}
        </BotonPrimario>
      </div>
    </div>
  );
}
