import { ROLES_TODOS } from '../../src/modules/auth/domain/politica-roles';
import type { Rol } from '../../src/shared/auth/tipos';

export { ROLES_TODOS };

/** Rutas de operación que no llevan el prefijo `/api/v1` (contracts/api-v1.md, *Operación*). */
export const RUTAS_SIN_PREFIJO: readonly string[] = ['/health', '/metrics'];

export type AccesoEsperado = 'publica' | readonly Rol[];

/**
 * Quién puede usar cada ruta según contracts/api-v1.md. `rbac.e2e-spec.ts` la compara con los
 * metadatos `@Public` / `@Roles` de **todas** las rutas registradas: una ruta nueva sin fila aquí,
 * o con roles distintos, hace fallar la prueba. US4, US5 y US6 añaden aquí sus rutas.
 */
export const MATRIZ_ESPERADA: Readonly<Record<string, AccesoEsperado>> = {
  // Operación.
  'GET /health': 'publica',
  'GET /metrics': 'publica',
  // Autenticación.
  'POST /api/v1/auth/registro': 'publica',
  'POST /api/v1/auth/login': 'publica',
  'POST /api/v1/auth/refresh': 'publica',
  'GET /api/v1/auth/sesion': ROLES_TODOS,
  'POST /api/v1/auth/logout': ROLES_TODOS,
  'PUT /api/v1/auth/password': ROLES_TODOS,
  // Documentos legales y consentimientos.
  'GET /api/v1/documentos-legales/vigentes': 'publica',
  'POST /api/v1/consentimientos': ROLES_TODOS,
  // Perfil (US4): solo postulante y estudiante; el cambio de rol, solo el postulante.
  'GET /api/v1/perfil': ['postulante', 'estudiante'],
  'PATCH /api/v1/perfil': ['postulante', 'estudiante'],
  'POST /api/v1/perfil/rol': ['postulante'],
  // Administración de usuarios (US5): solo administrador.
  'GET /api/v1/admin/usuarios': ['administrador'],
  'POST /api/v1/admin/usuarios': ['administrador'],
  'POST /api/v1/admin/usuarios/:id/suspender': ['administrador'],
  'POST /api/v1/admin/usuarios/:id/reactivar': ['administrador'],
  'POST /api/v1/admin/usuarios/:id/password-temporal': ['administrador'],
  // Eliminación de la cuenta (US6): cualquier rol; cancelar acepta además el token restringido.
  'POST /api/v1/cuenta/eliminacion': ROLES_TODOS,
  'POST /api/v1/cuenta/eliminacion/cancelar': ROLES_TODOS,
  // Catálogo mínimo.
  'GET /api/v1/carreras/opciones': 'publica',
  // Test vocacional RIASEC (F05b): solo postulante y estudiante.
  'GET /api/v1/test-vocacional/cuestionario': ['postulante', 'estudiante'],
  'POST /api/v1/test-vocacional/respuestas': ['postulante', 'estudiante'],
  'GET /api/v1/test-vocacional/resultado': ['postulante', 'estudiante'],
};
