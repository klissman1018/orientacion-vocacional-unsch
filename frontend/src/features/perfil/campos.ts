/** Nombre legible de cada campo pendiente del perfil (`avance.faltantes` de la API). */
export const NOMBRE_CAMPO: Record<string, string> = {
  nombres: 'Tus nombres',
  apellidos: 'Tus apellidos',
  colegioProcedencia: 'Tu colegio',
  carreraId: 'Tu carrera',
  ciclo: 'Tu ciclo',
  preferencias: 'Tus preferencias de estudio',
};

/** Sección del perfil donde se completa cada campo (para los enlaces de lo que falta). */
export const SECCION_DE_CAMPO: Record<string, string> = {
  nombres: 'sobre-ti',
  apellidos: 'sobre-ti',
  colegioProcedencia: 'tu-colegio',
  carreraId: 'tu-carrera',
  ciclo: 'tu-carrera',
  preferencias: 'preferencias',
};
