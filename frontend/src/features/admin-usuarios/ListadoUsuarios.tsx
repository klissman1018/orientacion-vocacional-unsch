import { useEffect, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router';
import { useAuth } from '../../app/auth/contexto';
import type { Rol } from '../../shared/http/tipos';
import { Aviso } from '../../shared/ui/Aviso';
import { EnlaceBoton } from '../../shared/ui/boton/EnlaceBoton';
import { CampoSelect } from '../../shared/ui/campos/CampoSelect';
import { CampoTexto } from '../../shared/ui/campos/CampoTexto';
import { Paginador } from '../../shared/ui/Paginador';
import { AccionUsuario, type TipoAccion } from './AccionUsuario';
import { TAMANO_PAGINA, type UsuarioAdmin, useUsuarios } from './api';
import { fechaCorta, NOMBRE_ESTADO, NOMBRE_ROL, nombreVisible } from './textos';
import banda from '../../shared/ui/pantalla-banda.module.css';
import estilos from './admin-usuarios.module.css';

const ESPERA_BUSQUEDA_MS = 300;
const ROLES: readonly Rol[] = ['postulante', 'estudiante', 'orientador', 'administrador'];
const ESTADOS: readonly UsuarioAdmin['estado'][] = [
  'activa',
  'suspendida',
  'pendiente_eliminacion',
];

const esRol = (v: string | null): v is Rol =>
  v !== null && (ROLES as readonly string[]).includes(v);
const esEstado = (v: string | null): v is UsuarioAdmin['estado'] =>
  v !== null && (ESTADOS as readonly string[]).includes(v);

/** Búsqueda con *debounce*: solo se aplica 300 ms después de la última tecla. */
function useDebounce<T>(valor: T, espera: number): T {
  const [aplicado, setAplicado] = useState(valor);
  useEffect(() => {
    const temporizador = window.setTimeout(() => setAplicado(valor), espera);
    return () => window.clearTimeout(temporizador);
  }, [valor, espera]);
  return aplicado;
}

function IconoEstado({ estado }: { estado: UsuarioAdmin['estado'] }) {
  const trazo =
    estado === 'activa'
      ? 'm6.5 12.5 3.5 3.5 7.5-8'
      : estado === 'suspendida'
        ? 'M8 8v8M16 8v8'
        : 'M7 12h10';
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={trazo} />
    </svg>
  );
}

interface AccionAbierta {
  usuario: UsuarioAdmin;
  accion: TipoAccion;
}

/** `/admin/usuarios` (FR-028, FR-029): buscar, filtrar y gestionar las cuentas de la universidad. */
export function ListadoUsuarios() {
  const { usuario: yo } = useAuth();
  const { state } = useLocation() as { state: { creado?: string } | null };
  const [parametros, setParametros] = useSearchParams();
  const rol = esRol(parametros.get('rol')) ? (parametros.get('rol') as Rol) : undefined;
  const estado = esEstado(parametros.get('estado'))
    ? (parametros.get('estado') as UsuarioAdmin['estado'])
    : undefined;
  const pagina = Math.max(1, Number(parametros.get('pagina')) || 1);
  const qUrl = parametros.get('q') ?? '';

  const [texto, setTexto] = useState(qUrl);
  const textoAplicado = useDebounce(texto, ESPERA_BUSQUEDA_MS);
  const [abierta, setAbierta] = useState<AccionAbierta | null>(null);

  /** Cambia filtros en la URL (se pueden compartir y sobreviven a recargar); vuelve a la página 1. */
  const actualizar = (cambios: Record<string, string | undefined>) => {
    setParametros(
      (actuales) => {
        const siguientes = new URLSearchParams(actuales);
        for (const [clave, valor] of Object.entries(cambios)) {
          if (valor) siguientes.set(clave, valor);
          else siguientes.delete(clave);
        }
        if (!('pagina' in cambios)) siguientes.delete('pagina');
        return siguientes;
      },
      { replace: true },
    );
  };

  // La API pide al menos 2 letras: con una sola no se busca (ni se borra lo anterior).
  useEffect(() => {
    const limpio = textoAplicado.trim();
    if (limpio.length === 1 || limpio === qUrl) return;
    actualizar({ q: limpio || undefined });
    // `actualizar` cambia en cada render; solo importa el texto aplicado.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [textoAplicado]);

  const q = qUrl.length >= 2 ? qUrl : undefined;
  const consulta = useUsuarios({ q, rol, estado, pagina });
  const datos = consulta.data;
  const hayFiltros = Boolean(q || rol || estado);

  return (
    <div className={`${banda.pantalla} ${banda.ancho}`} data-pantalla-completa>
      <div className={banda.banda}>
        <header className={`${banda.cabecera} ${estilos.cabecera}`}>
          <div>
            <h1 className={estilos.titulo}>Usuarios</h1>
            <p className={estilos.resumen} aria-live="polite">
              {datos ? `${datos.total} ${datos.total === 1 ? 'cuenta' : 'cuentas'}` : ' '}
            </p>
          </div>
          <EnlaceBoton to="/admin/usuarios/nuevo" variante="primario" className={estilos.crear}>
            Crear cuenta
          </EnlaceBoton>
        </header>
      </div>

      <div className={`${banda.cuerpo} ${estilos.pagina}`}>
        {state?.creado && (
          <Aviso variante="exito" titulo={`Listo, creamos la cuenta de ${state.creado}.`}>
            Comunícale la contraseña temporal en persona: la cambiará al ingresar por primera vez.
          </Aviso>
        )}

        <div className={estilos.filtros} role="search">
          <CampoTexto
            etiqueta="Buscar por correo o nombre"
            type="search"
            autoComplete="off"
            spellCheck={false}
            placeholder="Por ejemplo, quispe"
            value={texto}
            onChange={(evento) => setTexto(evento.target.value)}
            className={estilos.busqueda}
          />
          <CampoSelect
            etiqueta="Rol"
            value={rol ?? ''}
            onChange={(evento) => actualizar({ rol: evento.target.value || undefined })}
          >
            <option value="">Todos los roles</option>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {NOMBRE_ROL[r]}
              </option>
            ))}
          </CampoSelect>
          <CampoSelect
            etiqueta="Estado"
            value={estado ?? ''}
            onChange={(evento) => actualizar({ estado: evento.target.value || undefined })}
          >
            <option value="">Todos los estados</option>
            {ESTADOS.map((e) => (
              <option key={e} value={e}>
                {NOMBRE_ESTADO[e]}
              </option>
            ))}
          </CampoSelect>
        </div>

        {consulta.isPending ? (
          <Aviso variante="carga" titulo="Cargando usuarios…" />
        ) : consulta.isError && !datos ? (
          <Aviso
            variante="error"
            titulo="No pudimos cargar los usuarios. Revisa tu internet e inténtalo otra vez."
            onReintentar={() => void consulta.refetch()}
          />
        ) : datos && datos.items.length === 0 ? (
          <Aviso
            variante="vacio"
            titulo={hayFiltros ? 'No hay usuarios con esos filtros' : 'Todavía no hay usuarios'}
          >
            {hayFiltros ? 'Prueba con otra búsqueda o quita algún filtro.' : null}
          </Aviso>
        ) : datos ? (
          <>
            <table
              role="table"
              className={estilos.tabla}
              aria-busy={consulta.isFetching || undefined}
              data-actualizando={consulta.isPlaceholderData || undefined}
            >
              <caption className="solo-lector">Usuarios de tu universidad</caption>
              <thead role="rowgroup">
                <tr role="row">
                  <th role="columnheader" scope="col">
                    Persona
                  </th>
                  <th role="columnheader" scope="col">
                    Rol
                  </th>
                  <th role="columnheader" scope="col">
                    Estado
                  </th>
                  <th role="columnheader" scope="col">
                    Último acceso
                  </th>
                  <th role="columnheader" scope="col">
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody role="rowgroup">
                {datos.items.map((u) => {
                  const esYo = u.id === yo?.id;
                  return (
                    <tr role="row" key={u.id} className={estilos.fila}>
                      <td role="cell" className={estilos.persona}>
                        <span className={estilos.nombre}>
                          {nombreVisible(u)}
                          {esYo && <span className={estilos.tu}> (tú)</span>}
                        </span>
                        {(u.nombres || u.apellidos) && (
                          <span className={estilos.correo}>{u.email}</span>
                        )}
                      </td>
                      <td role="cell" data-etiqueta="Rol" className={estilos.dato}>
                        {NOMBRE_ROL[u.rol]}
                      </td>
                      <td role="cell" data-etiqueta="Estado" className={estilos.dato}>
                        <span className={estilos.estado} data-estado={u.estado}>
                          <IconoEstado estado={u.estado} />
                          {NOMBRE_ESTADO[u.estado]}
                        </span>
                      </td>
                      <td role="cell" data-etiqueta="Último acceso" className={estilos.dato}>
                        {fechaCorta(u.ultimoAcceso)}
                      </td>
                      <td role="cell" className={estilos.acciones}>
                        {!esYo && u.estado === 'activa' && (
                          <button
                            type="button"
                            className={estilos.accion}
                            onClick={() => setAbierta({ usuario: u, accion: 'suspender' })}
                            aria-label={`Suspender a ${nombreVisible(u)}`}
                          >
                            Suspender
                          </button>
                        )}
                        {u.estado === 'suspendida' && (
                          <button
                            type="button"
                            className={estilos.accion}
                            onClick={() => setAbierta({ usuario: u, accion: 'reactivar' })}
                            aria-label={`Reactivar a ${nombreVisible(u)}`}
                          >
                            Reactivar
                          </button>
                        )}
                        {!esYo && u.estado !== 'pendiente_eliminacion' && (
                          <button
                            type="button"
                            className={estilos.accion}
                            onClick={() => setAbierta({ usuario: u, accion: 'password' })}
                            aria-label={`Asignar una contraseña temporal a ${nombreVisible(u)}`}
                          >
                            Contraseña temporal
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            <Paginador
              pagina={datos.pagina}
              total={datos.total}
              tamano={TAMANO_PAGINA}
              cargando={consulta.isPlaceholderData}
              onCambiar={(nueva) => actualizar({ pagina: String(nueva) })}
            />
            {consulta.isError && (
              <Aviso
                variante="error"
                titulo="No pudimos actualizar la lista. Lo que ves puede estar desactualizado."
                onReintentar={() => void consulta.refetch()}
              />
            )}
          </>
        ) : null}

        <AccionUsuario
          usuario={abierta?.usuario ?? null}
          accion={abierta?.accion ?? null}
          onCerrar={() => setAbierta(null)}
        />
      </div>
    </div>
  );
}
