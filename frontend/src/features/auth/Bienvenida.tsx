import { Link } from 'react-router';
import fotoGrupo from '../../assets/fotos/grupo-estudio.webp';
import fotoPortada from '../../assets/fotos/portada-canon.webp';
import { EnlaceBoton } from '../../shared/ui/boton/EnlaceBoton';
import { Wari } from '../../shared/ui/wari/Wari';
import estilos from './bienvenida.module.css';

/** Los tres pasos de "Así empieza tu camino": solo texto, no lleva a ningún lado. */
const PASOS = [
  {
    titulo: 'Crea tu cuenta',
    texto: 'Cuéntanos si estás por postular o si ya estudias en la UNSCH.',
  },
  { titulo: 'Haz el test', texto: 'Responde 42 actividades en unos 8 minutos.' },
  {
    titulo: 'Conoce tus carreras',
    texto: 'Mira qué carreras de la UNSCH se parecen a lo que te gusta hacer.',
  },
] as const;

/** `/`: Wari da la bienvenida y lleva a crear la cuenta o a ingresar (FR-035). */
export function Bienvenida() {
  return (
    <div className={estilos.bienvenida} data-pantalla-completa>
      <div className={estilos.portada}>
        <img
          src={fotoPortada}
          alt="Joven de espaldas, sentado al borde de un cañón, mirando el río que rodea una gran roca"
          width={1600}
          height={1173}
          fetchPriority="high"
          className={estilos.fotoPortada}
        />
        <div className={estilos.velo} aria-hidden="true" />

        <div className={estilos.textoPortada}>
          <div className={estilos.columna}>
            <div className={estilos.saludo}>
              <Wari tamano={92} className={estilos.wari} />
              <p>¡Hola! Soy Wari. Descubramos juntos tu camino.</p>
            </div>
            <h1 className={estilos.titulo}>De lo que te apasiona a tu carrera, paso a paso.</h1>
            <p className={estilos.lema}>
              Orientación vocacional de la Universidad Nacional de San Cristóbal de Huamanga.
            </p>

            <div className={estilos.acciones}>
              <EnlaceBoton to="/registro/rol" variante="primario">
                Crear mi cuenta
              </EnlaceBoton>
              <EnlaceBoton to="/ingresar" variante="sobreGuinda">
                Ya tengo cuenta
              </EnlaceBoton>
            </div>
            <p className={estilos.legal}>
              Al crear tu cuenta aceptarás los <Link to="/legal/terminos">términos de uso</Link> y
              la <Link to="/legal/privacidad">política de privacidad</Link>.
            </p>
          </div>
        </div>
      </div>

      <section className={estilos.camino} aria-labelledby="titulo-camino">
        <img
          src={fotoGrupo}
          alt="Grupo de jóvenes estudiando con laptops alrededor de una mesa de madera"
          width={1600}
          height={1068}
          loading="lazy"
          className={estilos.fotoGrupo}
        />
        <div className={estilos.textoCamino}>
          <h2 id="titulo-camino" className={estilos.tituloCamino}>
            Así empieza tu camino
          </h2>
          <ol className={estilos.pasos}>
            {PASOS.map((paso, indice) => (
              <li key={paso.titulo} className={estilos.paso}>
                <span className={estilos.numero} aria-hidden="true">
                  {indice + 1}
                </span>
                <div>
                  <h3 className={estilos.tituloPaso}>{paso.titulo}</h3>
                  <p>{paso.texto}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </div>
  );
}
