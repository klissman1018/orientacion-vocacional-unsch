import type { Rol } from '../../shared/http/tipos';
import type { UsuarioAdmin } from './api';

export const NOMBRE_ROL: Record<Rol, string> = {
  postulante: 'Postulante',
  estudiante: 'Estudiante',
  orientador: 'Orientador',
  administrador: 'Administrador',
};

export const NOMBRE_ESTADO: Record<UsuarioAdmin['estado'], string> = {
  activa: 'Activa',
  suspendida: 'Suspendida',
  pendiente_eliminacion: 'Por eliminar',
};

/** "Ana Ríos", o el correo si aún no tiene nombre. */
export function nombreVisible(u: Pick<UsuarioAdmin, 'nombres' | 'apellidos' | 'email'>): string {
  const nombre = [u.nombres, u.apellidos].filter(Boolean).join(' ').trim();
  return nombre || u.email;
}

const FECHA = new Intl.DateTimeFormat('es-PE', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'America/Lima',
});

export function fechaCorta(iso: string | null): string {
  return iso ? FECHA.format(new Date(iso)) : 'Nunca';
}
