import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useAuth } from '../../app/auth/contexto';
import { Aviso } from '../../shared/ui/Aviso';
import { BotonSecundario } from '../../shared/ui/boton/BotonSecundario';
import { EnlaceBoton } from '../../shared/ui/boton/EnlaceBoton';
import { DIAS_GRACIA } from './api';
import banda from '../../shared/ui/pantalla-banda.module.css';
import estilos from './cuenta.module.css';

/**
 * `/cuenta`: correo, cambio de contraseña, cierre de sesión, documentos legales y, en una zona
 * aparte, la eliminación de la cuenta (FR-030).
 */
export function MiCuenta() {
  const { usuario, cerrarSesion } = useAuth();
  const [parametros] = useSearchParams();
  const [cerrando, setCerrando] = useState(false);

  if (!usuario) return null;

  const salir = () => {
    setCerrando(true);
    // Cierra en la API, limpia el token y la caché de TanStack Query y lleva a /ingresar.
    void cerrarSesion();
  };

  return (
    <div className={banda.pantalla} data-pantalla-completa>
      <div className={banda.banda}>
        <div className={banda.cabecera}>
          <h1>Mi cuenta</h1>
        </div>
      </div>

      <div className={`${banda.cuerpo} ${estilos.cuenta}`}>
        {parametros.get('cambio') === 'ok' && (
          <Aviso variante="exito" titulo="Listo, cambiaste tu contraseña." />
        )}

        <div className={estilos.paneles}>
          <section className={banda.panel} aria-labelledby="titulo-acceso">
            <h2 id="titulo-acceso" className={estilos.subtitulo}>
              Tu acceso
            </h2>
            <dl className={estilos.datos}>
              <dt>Correo</dt>
              <dd className={estilos.correo}>{usuario.email}</dd>
            </dl>
            <EnlaceBoton to="/cambiar-contrasena">Cambiar contraseña</EnlaceBoton>
          </section>

          <section className={banda.panel} aria-labelledby="titulo-legal">
            <h2 id="titulo-legal" className={estilos.subtitulo}>
              Documentos
            </h2>
            <ul className={estilos.enlaces}>
              <li>
                <Link to="/legal/terminos">Términos de uso</Link>
              </li>
              <li>
                <Link to="/legal/privacidad">Política de privacidad</Link>
              </li>
            </ul>
          </section>
        </div>

        <BotonSecundario onClick={salir} cargando={cerrando} textoCargando="Cerrando sesión">
          Cerrar sesión
        </BotonSecundario>

        <section className={estilos.zonaEliminar} aria-labelledby="titulo-eliminar">
          <h2 id="titulo-eliminar" className={estilos.subtitulo}>
            Eliminar mi cuenta
          </h2>
          <p className={estilos.avisoEliminar}>
            Se borrarán tus datos personales. Tendrás {DIAS_GRACIA} días para arrepentirte.
          </p>
          <EnlaceBoton to="/cuenta/eliminar">Eliminar mi cuenta</EnlaceBoton>
        </section>
      </div>
    </div>
  );
}
