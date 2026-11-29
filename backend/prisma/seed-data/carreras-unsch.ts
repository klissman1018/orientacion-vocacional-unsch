// PROVISIONAL: pendiente de verificar con el prospecto de admisión vigente de la UNSCH
//
// Lista armada de memoria a partir de las escuelas profesionales conocidas de la Universidad
// Nacional de San Cristóbal de Huamanga. Puede tener nombres inexactos, carreras faltantes o
// carreras que ya no se ofrecen, y el área académica asignada a cada una es una aproximación.
// La verificación contra la fuente oficial queda registrada en la tarea T167; al terminarla,
// corrige la lista y cambia CARRERAS_VERIFICADAS a true.

export type AreaAcademicaSeed = 'ciencias' | 'letras' | 'biomedicas' | 'ingenierias';

export interface CarreraSeed {
  nombre: string;
  slug: string;
  areaAcademica: AreaAcademicaSeed;
}

/** `false` mientras la lista no se compare con el prospecto vigente. El seed muestra un aviso. */
export const CARRERAS_VERIFICADAS = false;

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

  // Ciencias
  { nombre: 'Biología', slug: 'biologia', areaAcademica: 'ciencias' },
  {
    nombre: 'Ciencias Físico-Matemáticas',
    slug: 'ciencias-fisico-matematicas',
    areaAcademica: 'ciencias',
  },
  { nombre: 'Estadística', slug: 'estadistica', areaAcademica: 'ciencias' },

  // Biomédicas
  { nombre: 'Medicina Humana', slug: 'medicina-humana', areaAcademica: 'biomedicas' },
  { nombre: 'Enfermería', slug: 'enfermeria', areaAcademica: 'biomedicas' },
  { nombre: 'Obstetricia', slug: 'obstetricia', areaAcademica: 'biomedicas' },
  { nombre: 'Farmacia y Bioquímica', slug: 'farmacia-y-bioquimica', areaAcademica: 'biomedicas' },
  { nombre: 'Medicina Veterinaria', slug: 'medicina-veterinaria', areaAcademica: 'biomedicas' },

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
