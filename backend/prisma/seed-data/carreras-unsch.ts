// Escuelas profesionales de la Universidad Nacional de San Cristóbal de Huamanga: 31 escuelas.
// Las 28 primeras están en 9 facultades; las 3 nuevas (Arquitectura, Ingeniería Ambiental y
// Psicología) funcionan desde el semestre 2026-I.
//
// Fuentes:
// - 28 escuelas: portal institucional de la UNSCH (enlinea.unsch.edu.pe) y lista de carreras de
//   admisión. Verificadas el 2026-11-28.
// - 3 escuelas nuevas (consultadas el 2026-11-29):
//   https://enlinea.unsch.edu.pe/index.php/unsch-garantiza-inicio-ordenado-de-las-tres-nuevas-escuelas-profesionales-para-el-semestre-2026-i/
//   https://www.gob.pe/institucion/unsch/noticias/1446931-unsch-conmemora-primer-aniversario-de-tres-escuelas-profesionales
//   La facultad de las tres está pendiente de confirmar. El esquema de F01 todavía no tiene la
//   columna de facultad en `carreras`, así que no se registra ninguna.
//
// Si la universidad abre o cierra una escuela, actualiza esta lista: el seed desactiva
// (no borra) las carreras de la UNSCH que ya no figuren aquí.

export type AreaAcademicaSeed = 'ciencias' | 'letras' | 'biomedicas' | 'ingenierias';

export interface CarreraSeed {
  nombre: string;
  slug: string;
  areaAcademica: AreaAcademicaSeed;
}

/** `true`: la lista coincide con la fuente oficial (ver el comentario de arriba). */
export const CARRERAS_VERIFICADAS = true;

export const CARRERAS_UNSCH: readonly CarreraSeed[] = [
  // Ingenierías
  { nombre: 'Ingeniería Agrícola', slug: 'ingenieria-agricola', areaAcademica: 'ingenierias' },
  {
    nombre: 'Ingeniería Agroforestal',
    slug: 'ingenieria-agroforestal',
    areaAcademica: 'ingenierias',
  },
  {
    nombre: 'Ingeniería Agroindustrial',
    slug: 'ingenieria-agroindustrial',
    areaAcademica: 'ingenierias',
  },
  { nombre: 'Ingeniería Civil', slug: 'ingenieria-civil', areaAcademica: 'ingenierias' },
  { nombre: 'Ingeniería de Minas', slug: 'ingenieria-de-minas', areaAcademica: 'ingenierias' },
  {
    nombre: 'Ingeniería de Sistemas',
    slug: 'ingenieria-de-sistemas',
    areaAcademica: 'ingenierias',
  },
  {
    nombre: 'Ingeniería en Industrias Alimentarias',
    slug: 'ingenieria-en-industrias-alimentarias',
    areaAcademica: 'ingenierias',
  },
  { nombre: 'Ingeniería Química', slug: 'ingenieria-quimica', areaAcademica: 'ingenierias' },
  { nombre: 'Agronomía', slug: 'agronomia', areaAcademica: 'ingenierias' },
  // Nuevas desde 2026-I. Facultad pendiente de confirmar.
  { nombre: 'Arquitectura', slug: 'arquitectura', areaAcademica: 'ingenierias' },
  { nombre: 'Ingeniería Ambiental', slug: 'ingenieria-ambiental', areaAcademica: 'ingenierias' },

  // Ciencias
  { nombre: 'Biología', slug: 'biologia', areaAcademica: 'ciencias' },
  {
    nombre: 'Ciencias Físico-Matemáticas',
    slug: 'ciencias-fisico-matematicas',
    areaAcademica: 'ciencias',
  },

  // Biomédicas
  { nombre: 'Medicina Humana', slug: 'medicina-humana', areaAcademica: 'biomedicas' },
  { nombre: 'Enfermería', slug: 'enfermeria', areaAcademica: 'biomedicas' },
  { nombre: 'Obstetricia', slug: 'obstetricia', areaAcademica: 'biomedicas' },
  { nombre: 'Farmacia y Bioquímica', slug: 'farmacia-y-bioquimica', areaAcademica: 'biomedicas' },
  { nombre: 'Medicina Veterinaria', slug: 'medicina-veterinaria', areaAcademica: 'biomedicas' },
  // Nueva desde 2026-I. Facultad pendiente de confirmar; el área académica (biomédicas) también
  // está pendiente de confirmar.
  { nombre: 'Psicología', slug: 'psicologia', areaAcademica: 'biomedicas' },

  // Letras
  { nombre: 'Derecho', slug: 'derecho', areaAcademica: 'letras' },
  {
    nombre: 'Ciencias de la Comunicación',
    slug: 'ciencias-de-la-comunicacion',
    areaAcademica: 'letras',
  },
  { nombre: 'Antropología Social', slug: 'antropologia-social', areaAcademica: 'letras' },
  { nombre: 'Arqueología e Historia', slug: 'arqueologia-e-historia', areaAcademica: 'letras' },
  { nombre: 'Trabajo Social', slug: 'trabajo-social', areaAcademica: 'letras' },
  { nombre: 'Economía', slug: 'economia', areaAcademica: 'letras' },
  { nombre: 'Contabilidad y Auditoría', slug: 'contabilidad-y-auditoria', areaAcademica: 'letras' },
  {
    nombre: 'Administración de Empresas',
    slug: 'administracion-de-empresas',
    areaAcademica: 'letras',
  },
  { nombre: 'Educación Inicial', slug: 'educacion-inicial', areaAcademica: 'letras' },
  { nombre: 'Educación Primaria', slug: 'educacion-primaria', areaAcademica: 'letras' },
  { nombre: 'Educación Secundaria', slug: 'educacion-secundaria', areaAcademica: 'letras' },
  { nombre: 'Educación Física', slug: 'educacion-fisica', areaAcademica: 'letras' },
];
