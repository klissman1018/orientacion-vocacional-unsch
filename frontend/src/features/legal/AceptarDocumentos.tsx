import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { useAuth } from '../../app/auth/contexto';
import { inicioPorRol, volverSeguro } from '../../app/auth/redirecciones';
import { mensajeDeError } from '../../shared/errores/mensajes';
import { ErrorApi } from '../../shared/http/problema';
import { MENSAJES } from '../../shared/validacion/reglas';
import type { TipoDocumentoLegal } from '../../shared/http/tipos';
import { Aviso } from '../../shared/ui/Aviso';
import { BotonPrimario } from '../../shared/ui/boton/BotonPrimario';
import { Casilla } from '../../shared/ui/campos/Casilla';
import { HojaInferior } from '../../shared/ui/HojaInferior';
import { BurbujaWari } from '../../shared/ui/wari/BurbujaWari';
import { ContenidoLegal } from './ContenidoLegal';
import { describirVersion, NOMBRE_DOCUMENTO, useAceptarDocumentos, useVigentes } from './api';
import banda from '../../shared/ui/pantalla-banda.module.css';
import estilos from './legal.module.css';

/**
 * `/aceptar-documentos` (FR-009): hay documentos legales vigentes sin aceptar. Si la persona ya
 * había aceptado una versión anterior, es una actualización; si nunca aceptó ninguna (por
 * ejemplo, el personal creado por un administrador), es una bienvenida.
 */
export function AceptarDocumentos() {
  const { usuario, iniciarSesion } = useAuth();
  const navigate = useNavigate();
  const [parametros] = useSearchParams();
  const vigentes = useVigentes(usuario?.universidad.slug);
  const aceptar = useAceptarDocumentos();
  const [marcados, setMarcados] = useState<Partial<Record<TipoDocumentoLegal, boolean>>>({});
  const [tutor, setTutor] = useState(false);
  const [faltantes, setFaltantes] = useState(false);
  const [abierto, setAbierto] = useState<TipoDocumentoLegal | null>(null);

  if (!usuario) return null;
  const pendientes = usuario.documentosPendientes;
  const esActualizacion = pendientes.some(({ versionAceptada }) => versionAceptada !== null);
  const documentoAbierto = abierto ? vigentes.data?.[abierto] : undefined;

  const continuar = () => {
    const todosMarcados = pendientes.every(({ tipo }) => marcados[tipo]);
    if (!todosMarcados || (usuario.requiereTutor && !tutor)) {
      setFaltantes(true);
      return;
    }
    const { terminos, privacidad } = vigentes.data ?? {};
    if (!terminos || !privacidad) return;
    aceptar.mutate(
      {
        terminosVersion: terminos.version,
        privacidadVersion: privacidad.version,
        ...(usuario.requiereTutor && { declaracionTutor: true }),
      },
      {
        onSuccess: (sesion) => {
          iniciarSesion(sesion);
          void navigate(volverSeguro(parametros.get('volver'), inicioPorRol(sesion.usuario.rol)), {
            replace: true,
          });
        },
        onError: (error) => {
          // Se publicó otra versión mientras tanto: se recargan y se vuelve a pedir.
          if (error instanceof ErrorApi && error.code === 'version_desactualizada') {
            setMarcados({});
            setTutor(false);
            void vigentes.refetch();
          }
        },
      },
    );
  };

  return (
    <div className={`${banda.pantalla} ${banda.angosto}`} data-pantalla-completa>
      <div className={banda.banda}>
        <div className={banda.cabecera}>
          <BurbujaWari como="h1" sinBurbuja>
            {esActualizacion
              ? 'Actualizamos nuestras reglas. Revisemos juntos los cambios.'
              : 'Antes de empezar, lee y acepta nuestras reglas.'}
          </BurbujaWari>
        </div>
      </div>

      <div className={`${banda.cuerpo} ${estilos.aceptar}`}>
        {vigentes.isPending && <Aviso variante="carga" titulo="Cargando los documentos…" />}
        {vigentes.isError && (
          <Aviso
            variante="error"
            titulo="No pudimos cargar los documentos. Revisa tu internet e inténtalo otra vez."
            onReintentar={() => void vigentes.refetch()}
          />
        )}

        {vigentes.data && (
          <ul className={estilos.lista}>
            {pendientes.map(({ tipo, versionAceptada }) => {
              const documento = vigentes.data[tipo];
              return (
                <li key={tipo} className={banda.panel}>
                  {documento && <p className={estilos.meta}>{describirVersion(documento)}</p>}
                  <Casilla
                    checked={marcados[tipo] ?? false}
                    onChange={(e) => setMarcados((m) => ({ ...m, [tipo]: e.target.checked }))}
                    error={
                      faltantes && !marcados[tipo]
                        ? 'Marca esta casilla para continuar.'
                        : undefined
                    }
                  >
                    {versionAceptada === null
                      ? `Acepto ${NOMBRE_DOCUMENTO[tipo]}`
                      : `Acepto la nueva versión de ${NOMBRE_DOCUMENTO[tipo]}`}
                  </Casilla>
                  <button
                    type="button"
                    className={estilos.leer}
                    aria-haspopup="dialog"
                    onClick={() => setAbierto(tipo)}
                  >
                    Leer el texto completo
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {vigentes.data && usuario.requiereTutor && (
          <div className={banda.panel}>
            <p className={estilos.meta}>Como tienes menos de 18 años</p>
            <Casilla
              checked={tutor}
              onChange={(e) => setTutor(e.target.checked)}
              error={faltantes && !tutor ? MENSAJES.tutor : undefined}
            >
              Mi mamá, papá o tutor conoce estos cambios y está de acuerdo.
            </Casilla>
          </div>
        )}

        {aceptar.isError && <Aviso variante="error" titulo={mensajeDeError(aceptar.error)} />}

        <BotonPrimario onClick={continuar} cargando={aceptar.isPending} disabled={!vigentes.data}>
          Aceptar y continuar
        </BotonPrimario>
      </div>

      <HojaInferior
        abierta={documentoAbierto !== undefined}
        onCerrar={() => setAbierto(null)}
        titulo={documentoAbierto?.titulo ?? ''}
        nombreRegion={documentoAbierto ? `Texto completo: ${documentoAbierto.titulo}` : undefined}
      >
        {documentoAbierto && <ContenidoLegal markdown={documentoAbierto.contenido} />}
      </HojaInferior>
    </div>
  );
}
