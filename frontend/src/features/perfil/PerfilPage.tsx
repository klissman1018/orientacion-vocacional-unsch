import { useState } from 'react';
import { useAuth } from '../../app/auth/contexto';
import { Aviso } from '../../shared/ui/Aviso';
import { BotonSecundario } from '../../shared/ui/boton/BotonSecundario';
import { useOpcionesCarreras } from '../catalogo/api';
import { type Perfil, usePerfil } from './api';
import { CambiarAEstudiante } from './CambiarAEstudiante';
import { NOMBRE_CAMPO, SECCION_DE_CAMPO } from './campos';
import { SeccionCarrera, SeccionColegio, SeccionPreferencias, SeccionSobreTi } from './Secciones';
import estilos from './perfil.module.css';
import { TarjetaTest } from '../test-vocacional/TarjetaTest';
import { Wari } from '../../shared/ui/wari/Wari';

/** El avance en la banda guinda: título, porcentaje y barra. */
function Avance({ avance }: { avance: Perfil['avance'] }) {
  return (
    <section className={estilos.avance} aria-labelledby="titulo-avance">
      <div className={estilos.cabeceraAvance}>
        <h2 id="titulo-avance" className={estilos.tituloAvance}>
          Tu avance
        </h2>
        <span className={estilos.porcentaje} aria-hidden="true">
          {avance.porcentaje} %
        </span>
      </div>
      <div
        role="progressbar"
        aria-label="Avance de tu perfil"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={avance.porcentaje}
        aria-valuetext={`${avance.porcentaje} % completo`}
        className={estilos.pista}
      >
        <span
          className={estilos.relleno}
          style={{ transform: `scaleX(${avance.porcentaje / 100})` }}
        />
      </div>
    </section>
  );
}

/** "Te falta": mapa del perfil al costado; cada pendiente lleva a la sección donde se completa. */
function TeFalta({ avance }: { avance: Perfil['avance'] }) {
  return (
    <div className={estilos.teFalta}>
      <div className={estilos.cabeceraTeFalta}>
        <Wari tamano={64} />
        <p className={estilos.detalleAvance}>
          {avance.faltantes.length > 0 ? 'Te falta:' : '¡Tu perfil está completo!'}
        </p>
      </div>
      {avance.faltantes.length > 0 && (
        <ul className={estilos.faltantes}>
          {avance.faltantes.map((campo) => (
            <li key={campo}>
              <a href={`#${SECCION_DE_CAMPO[campo] ?? ''}`}>{NOMBRE_CAMPO[campo] ?? campo}</a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Banda guinda con el título y, si se pasa, el avance. */
function Banda({ avance }: { avance?: Perfil['avance'] }) {
  return (
    <div className={estilos.banda}>
      <div className={estilos.textoBanda}>
        <div className={estilos.encabezado}>
          <h1 className={estilos.titulo}>Mi perfil</h1>
          <p className={estilos.introduccion}>
            Completarlo nos ayuda a orientarte mejor. Guarda cada parte cuando quieras.
          </p>
        </div>
        {avance && <Avance avance={avance} />}
      </div>
    </div>
  );
}

/** `/perfil` del postulante y del estudiante (US4, FR-023 a FR-027). */
export function PerfilPage() {
  const { usuario } = useAuth();
  const perfil = usePerfil();
  const rol = usuario?.rol;
  const esEstudiante = rol === 'estudiante';
  const [cambioAbierto, setCambioAbierto] = useState(false);
  // Las carreras se piden solo si se van a elegir (estudiante, o el diálogo del postulante).
  const carreras = useOpcionesCarreras(usuario?.universidad.slug, esEstudiante || cambioAbierto);

  if (perfil.isPending && !perfil.data) {
    return (
      <div className={estilos.perfil} data-pantalla-completa>
        <Banda />
        <div className={estilos.cuerpoSimple}>
          <Aviso variante="carga" titulo="Cargando tu perfil…" />
        </div>
      </div>
    );
  }
  // Si ya hay datos y falla una actualización en segundo plano, se siguen mostrando.
  if (perfil.isError && !perfil.data) {
    return (
      <div className={estilos.perfil} data-pantalla-completa>
        <Banda />
        <div className={estilos.cuerpoSimple}>
          <Aviso
            variante="error"
            titulo="No pudimos cargar tu perfil. Revisa tu internet e inténtalo otra vez."
            onReintentar={() => void perfil.refetch()}
          />
        </div>
      </div>
    );
  }

  const datos = perfil.data;
  return (
    <div className={estilos.perfil} data-pantalla-completa>
      <Banda avance={datos.avance} />

      <div className={estilos.cuerpo}>
        <TeFalta avance={datos.avance} />

        <div className={estilos.columnaPrincipal}>
          {/* Con `key` por rol, al pasar a estudiante las secciones se arman de nuevo. */}
          <div key={rol} className={estilos.secciones}>
            <SeccionSobreTi perfil={datos} />
            {esEstudiante ? (
              <SeccionCarrera
                perfil={datos}
                carreras={carreras.data}
                cargandoCarreras={carreras.isPending}
                errorCarreras={carreras.isError}
                onReintentarCarreras={() => void carreras.refetch()}
              />
            ) : (
              <SeccionColegio perfil={datos} />
            )}
            <SeccionPreferencias perfil={datos} />
          </div>

          <TarjetaTest />

          {rol === 'postulante' && (
            <section className={estilos.ingreso} aria-labelledby="titulo-ingreso">
              <h2 id="titulo-ingreso" className={estilos.tituloSeccion}>
                ¿Ya ingresaste a la universidad?
              </h2>
              <p className={estilos.dato}>
                Cuéntanos tu carrera y te acompañaremos como estudiante. No necesitas aprobación.
              </p>
              <BotonSecundario onClick={() => setCambioAbierto(true)}>
                Ya ingresé, ahora soy estudiante
              </BotonSecundario>
            </section>
          )}
        </div>
      </div>

      <CambiarAEstudiante
        abierto={cambioAbierto}
        onCerrar={() => setCambioAbierto(false)}
        carreras={carreras.data}
        cargandoCarreras={carreras.isPending}
      />
    </div>
  );
}
