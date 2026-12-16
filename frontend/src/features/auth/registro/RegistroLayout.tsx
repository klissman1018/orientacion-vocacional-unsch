import { useEffect, useRef } from 'react';
import { Link, Outlet, useLocation } from 'react-router';
import fotoPaso1 from '../../../assets/fotos/grupo-estudio.webp';
import fotoPaso2 from '../../../assets/fotos/estudiante-laptop.webp';
import fotoPaso3 from '../../../assets/fotos/conversacion.webp';
import { BarraPasos } from '../../../shared/ui/BarraPasos';
import { RegistroProvider } from './contexto';
import marco from '../../../shared/ui/pantalla-con-foto.module.css';
import estilos from './registro.module.css';

const PASOS: Record<string, { numero: number; volver: string }> = {
  '/registro/rol': { numero: 1, volver: '/' },
  '/registro/cuenta': { numero: 2, volver: '/registro/rol' },
  '/registro/datos': { numero: 3, volver: '/registro/cuenta' },
};

/** Foto de cada paso (ver `assets/fotos/README.md`); se cambia sin tocar nada más. */
const FOTOS: Record<
  number,
  { src: string; alt: string; ancho: number; alto: number; enfoque: string }
> = {
  1: {
    src: fotoPaso1,
    alt: 'Grupo de jóvenes estudiando con laptops alrededor de una mesa de madera',
    ancho: 1600,
    alto: 1068,
    enfoque: '34% 50%',
  },
  2: {
    src: fotoPaso2,
    alt: 'Vista desde arriba de una persona escribiendo en una laptop junto a un cuaderno abierto',
    ancho: 1344,
    alto: 1326,
    enfoque: '50% 30%',
  },
  3: {
    src: fotoPaso3,
    alt: 'Dos mujeres conversan sentadas junto a una mesa baja; una toma notas en una libreta',
    ancho: 1200,
    alto: 1224,
    enfoque: '50% 58%',
  },
};

/**
 * Los 3 pasos del registro: cabecera con "Volver" y la barra de avance. Al cambiar de paso, el
 * foco va al `<h1>` para que los lectores de pantalla anuncien la nueva pantalla, y el paso nuevo
 * entra deslizándose desde el lado hacia el que se avanza (o desde la izquierda al volver).
 */
export function RegistroLayout() {
  const { pathname } = useLocation();
  const paso = PASOS[pathname] ?? PASOS['/registro/rol'];
  // Dirección del último cambio: se calcula al renderizar, comparando con el paso anterior.
  const anterior = useRef(paso.numero);
  const direccion = paso.numero < anterior.current ? 'atras' : 'adelante';
  useEffect(() => {
    anterior.current = paso.numero;
  }, [paso.numero]);

  useEffect(() => {
    const titulo = document.querySelector<HTMLElement>('main h1');
    if (!titulo) return;
    titulo.setAttribute('tabindex', '-1');
    titulo.focus({ preventScroll: true });
  }, [pathname]);

  const foto = FOTOS[paso.numero] ?? FOTOS[1];

  return (
    <RegistroProvider>
      <div className={marco.marco} data-pantalla-completa>
        <div className={marco.foto}>
          <img
            src={foto.src}
            alt={foto.alt}
            width={foto.ancho}
            height={foto.alto}
            style={{ objectPosition: foto.enfoque }}
          />
        </div>
        <div className={marco.lado}>
          <div className={[marco.columna, estilos.registro].join(' ')}>
            <div className={estilos.cabecera}>
              <Link to={paso.volver} className={marco.volver} aria-label="Volver al paso anterior">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M15 5l-7 7 7 7" />
                </svg>
              </Link>
              <div className={estilos.barra}>
                <BarraPasos paso={paso.numero} total={3} />
              </div>
            </div>
            {/* `key`: cada paso es un elemento nuevo y su animación de entrada se reproduce. */}
            <div key={pathname} className={estilos.transicion} data-direccion={direccion}>
              <Outlet />
            </div>
          </div>
        </div>
      </div>
    </RegistroProvider>
  );
}
