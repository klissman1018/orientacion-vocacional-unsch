import type { Rol, UsuarioSesionDto } from '../../shared/http/tipos';

export const RUTAS = {
  bienvenida: '/',
  ingresar: '/ingresar',
  cancelarEliminacion: '/cancelar-eliminacion',
  cambiarContrasena: '/cambiar-contrasena',
  aceptarDocumentos: '/aceptar-documentos',
  sinPermiso: '/sin-permiso',
} as const;

const INICIO_POR_ROL: Record<Rol, string> = {
  postulante: '/inicio',
  estudiante: '/inicio',
  orientador: '/orientador',
  administrador: '/admin/usuarios',
};

export function inicioPorRol(rol: Rol): string {
  return INICIO_POR_ROL[rol];
}

/** `/ingresar?volver=…` para volver a la pantalla pedida tras ingresar (US3-AS3). */
export function rutaIngresar(volver?: string): string {
  if (
    !volver ||
    volver === RUTAS.bienvenida ||
    volver.startsWith(RUTAS.ingresar) ||
    volverSeguro(volver, '') === ''
  ) {
    return RUTAS.ingresar;
  }
  return `${RUTAS.ingresar}?volver=${encodeURIComponent(volver)}`;
}

/**
 * Solo se acepta un `volver` interno (empieza con una sola `/`): evita que un enlace
 * malicioso redirija fuera de la aplicación tras ingresar.
 */
export function volverSeguro(volver: string | null | undefined, porDefecto: string): string {
  if (!volver || !volver.startsWith('/') || volver.startsWith('//') || volver.startsWith('/\\')) {
    return porDefecto;
  }
  return volver;
}

export interface SituacionRuta {
  usuario: UsuarioSesionDto | null;
  /** `pathname + search` de la pantalla pedida. */
  ruta: string;
  /** Roles con acceso a la pantalla; sin roles, cualquier sesión sirve. */
  roles?: readonly Rol[];
}

/**
 * Adónde llevar a la persona antes de mostrar una pantalla protegida, o `null` si puede verla.
 * El orden es el de contracts/ui-rutas.md: sin sesión → cancelar eliminación → cambiar
 * contraseña → aceptar documentos → rol sin acceso.
 */
export function redireccionPara({ usuario, ruta, roles }: SituacionRuta): string | null {
  if (!usuario) return rutaIngresar(ruta);

  const camino = ruta.split('?')[0];
  const ir = (destino: string) => (camino === destino ? null : destino);

  if (usuario.eliminacion) return ir(RUTAS.cancelarEliminacion);
  if (usuario.debeCambiarPassword) return ir(RUTAS.cambiarContrasena);
  if (usuario.documentosPendientes.length > 0) return ir(RUTAS.aceptarDocumentos);
  if (roles && !roles.includes(usuario.rol)) return ir(RUTAS.sinPermiso);
  return null;
}
