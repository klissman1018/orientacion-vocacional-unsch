import { useAuth } from '../../app/auth/contexto';
import fotoBanda from '../../assets/fotos/estudiante-laptop.webp';
import { Aviso } from '../../shared/ui/Aviso';
import { EnlaceBoton } from '../../shared/ui/boton/EnlaceBoton';
import { BurbujaWari } from '../../shared/ui/wari/BurbujaWari';
import { useSesion } from '../auth/api';
import { NOMBRE_CAMPO } from '../perfil/campos';
import { TarjetaTest } from '../test-vocacional/TarjetaTest';
import estilos from './inicio.module.css';
import { nombreParaSaludo } from './saludo';

/** `/inicio` del postulante y del estudiante (FR-010). */
export function InicioUsuario() {
  const { usuario: usuarioSesion } = useAuth();
  const sesion = useSesion(usuarioSesion);
  const usuario = sesion.data ?? usuarioSesion;

  if (!usuario) {
    return sesion.isError ? (
      <Aviso
        variante="error"
        titulo="No pudimos cargar tu inicio. Revisa tu internet e inténtalo otra vez."
        onReintentar={() => void sesion.refetch()}
      />
    ) : (
      <Aviso variante="carga" titulo="Cargando tu inicio…" />
    );
  }

  const nombre = nombreParaSaludo(usuario.nombres, usuario.email);
  const avance = usuario.perfil;

  return (
    <div className={estilos.inicio} data-pantalla-completa>
      {/* Banda guinda: el saludo y el test van primero. */}
      <div className={estilos.banda}>
        <img
          src={fotoBanda}
          alt="Vista desde arriba de una persona escribiendo en una laptop junto a un cuaderno abierto"
          width={1344}
          height={1326}
          className={estilos.fotoBanda}
        />
        <div className={estilos.velo} aria-hidden="true" />
        <div className={estilos.textoBanda}>
          <BurbujaWari como="h1" sinBurbuja className={estilos.saludo}>
            {nombre ? `¡Hola, ${nombre}!` : '¡Hola!'}
          </BurbujaWari>
          <TarjetaTest variante="banda" />
        </div>
      </div>

      <div className={estilos.cuerpo}>
        {avance && (
          <section className={estilos.avance} aria-labelledby="titulo-avance">
            <div className={estilos.resumenAvance}>
              <div className={estilos.cabeceraAvance}>
                <h2 id="titulo-avance" className={estilos.tituloAvance}>
                  Tu perfil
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
              <EnlaceBoton to="/perfil" className={estilos.botonPerfil}>
                {avance.faltantes.length > 0 ? 'Completar mi perfil' : 'Ver mi perfil'}
              </EnlaceBoton>
            </div>
            <div className={estilos.panelFaltantes}>
              {avance.faltantes.length > 0 ? (
                <>
                  <p className={estilos.detalle}>
                    Completarlo nos ayuda a orientarte mejor. Te falta:
                  </p>
                  <ul className={estilos.faltantes}>
                    {avance.faltantes.map((campo) => (
                      <li key={campo}>{NOMBRE_CAMPO[campo] ?? campo}</li>
                    ))}
                  </ul>
                </>
              ) : (
                <p className={estilos.detalle}>¡Tu perfil está completo!</p>
              )}
            </div>
          </section>
        )}

        {sesion.isError && (
          <Aviso
            variante="error"
            titulo="No pudimos actualizar tus datos. Lo que ves puede estar desactualizado."
            onReintentar={() => void sesion.refetch()}
          />
        )}
      </div>
    </div>
  );
}
