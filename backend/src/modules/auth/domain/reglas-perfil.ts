/** Mensajes y opciones del perfil (contracts/reglas-validacion.md). */
export const MENSAJES_PERFIL = {
  nombres: 'Escribe tu nombre solo con letras.',
  colegio: 'Escribe el nombre de tu colegio.',
  carrera: 'Elige una carrera de la lista.',
  ciclo: 'El ciclo va del 1 al 12.',
  preferencias: 'Elige una opción de la lista.',
} as const;

export const MODALIDADES = ['presencial', 'semipresencial', 'sin_preferencia'] as const;
export const SEDES = ['huamanga', 'otra', 'sin_preferencia'] as const;
