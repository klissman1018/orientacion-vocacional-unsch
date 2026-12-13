// Perfil RIASEC aproximado de las 31 carreras de la UNSCH (F05b, specs/003-test-riasec).
//
// APROXIMACIÓN elaborada por el autor a partir de la teoría de Holland y de la naturaleza de
// cada carrera; no es una clasificación oficial ni está validada. Pesos de 0 a 1 por dimensión.
// Fuente de verdad para revisar: specs/003-test-riasec/revision-items-y-mapeo.md (§4).
// La semilla reescribe los pesos en cada ejecución: corregir un peso aquí y volver a sembrar.

export interface CarreraRiasecSeed {
  slug: string;
  /** Código esperado (las 3 dimensiones de mayor peso); una prueba lo verifica. */
  codigo: string;
  pesos: { R: number; I: number; A: number; S: number; E: number; C: number };
}

export const CARRERAS_RIASEC: readonly CarreraRiasecSeed[] = [
  // Ingeniería Agrícola: Riego, suelos y obras rurales; cálculo técnico
  {
    slug: 'ingenieria-agricola',
    codigo: 'RIC',
    pesos: { R: 0.9, I: 0.7, A: 0.2, S: 0.3, E: 0.4, C: 0.5 },
  },
  // Ingeniería Agroforestal: Trabajo de campo con bosques y cultivos; inventarios forestales
  {
    slug: 'ingenieria-agroforestal',
    codigo: 'RIC',
    pesos: { R: 0.9, I: 0.75, A: 0.2, S: 0.4, E: 0.3, C: 0.45 },
  },
  // Ingeniería Agroindustrial: Planta de procesos y orientación a productos y negocio
  {
    slug: 'ingenieria-agroindustrial',
    codigo: 'REI',
    pesos: { R: 0.8, I: 0.6, A: 0.2, S: 0.3, E: 0.65, C: 0.55 },
  },
  // Ingeniería Civil: Obras, estructuras y cálculo; normas y metrados
  {
    slug: 'ingenieria-civil',
    codigo: 'RIC',
    pesos: { R: 0.9, I: 0.7, A: 0.3, S: 0.25, E: 0.4, C: 0.6 },
  },
  // Ingeniería de Minas: Operación en campo, maquinaria y gestión de operaciones
  {
    slug: 'ingenieria-de-minas',
    codigo: 'RIE',
    pesos: { R: 0.95, I: 0.6, A: 0.1, S: 0.2, E: 0.5, C: 0.45 },
  },
  // Ingeniería de Sistemas: Resolver problemas con software; lógica y orden
  {
    slug: 'ingenieria-de-sistemas',
    codigo: 'IRC',
    pesos: { R: 0.7, I: 0.9, A: 0.3, S: 0.25, E: 0.4, C: 0.65 },
  },
  // Ingeniería en Industrias Alimentarias: Procesos de planta, laboratorio y control de calidad
  {
    slug: 'ingenieria-en-industrias-alimentarias',
    codigo: 'RIC',
    pesos: { R: 0.8, I: 0.75, A: 0.2, S: 0.3, E: 0.4, C: 0.6 },
  },
  // Ingeniería Química: Laboratorio, procesos y cálculo
  {
    slug: 'ingenieria-quimica',
    codigo: 'IRC',
    pesos: { R: 0.8, I: 0.9, A: 0.2, S: 0.2, E: 0.3, C: 0.6 },
  },
  // Agronomía: Cultivos en campo y extensión con productores
  { slug: 'agronomia', codigo: 'RIS', pesos: { R: 0.9, I: 0.7, A: 0.2, S: 0.4, E: 0.35, C: 0.3 } },
  // Arquitectura: Diseño creativo de espacios con base técnica
  {
    slug: 'arquitectura',
    codigo: 'ARI',
    pesos: { R: 0.7, I: 0.6, A: 0.9, S: 0.3, E: 0.4, C: 0.35 },
  },
  // Ingeniería Ambiental: Análisis ambiental, monitoreo en campo y comunidad
  {
    slug: 'ingenieria-ambiental',
    codigo: 'IRS',
    pesos: { R: 0.75, I: 0.8, A: 0.25, S: 0.5, E: 0.35, C: 0.4 },
  },
  // Biología: Investigación científica, laboratorio y campo
  { slug: 'biologia', codigo: 'IRC', pesos: { R: 0.7, I: 0.95, A: 0.3, S: 0.3, E: 0.2, C: 0.4 } },
  // Ciencias Físico-Matemáticas: Razonamiento abstracto y precisión
  {
    slug: 'ciencias-fisico-matematicas',
    codigo: 'ICR',
    pesos: { R: 0.5, I: 0.95, A: 0.3, S: 0.2, E: 0.2, C: 0.6 },
  },
  // Medicina Humana: Ciencia aplicada al cuidado de personas
  {
    slug: 'medicina-humana',
    codigo: 'ISR',
    pesos: { R: 0.6, I: 0.9, A: 0.2, S: 0.8, E: 0.35, C: 0.4 },
  },
  // Enfermería: Cuidado directo con base científica y práctica
  {
    slug: 'enfermeria',
    codigo: 'SIR',
    pesos: { R: 0.55, I: 0.65, A: 0.2, S: 0.9, E: 0.3, C: 0.5 },
  },
  // Obstetricia: Atención a la madre y al recién nacido
  {
    slug: 'obstetricia',
    codigo: 'SIR',
    pesos: { R: 0.5, I: 0.7, A: 0.2, S: 0.9, E: 0.3, C: 0.45 },
  },
  // Farmacia y Bioquímica: Laboratorio y control riguroso de medicamentos
  {
    slug: 'farmacia-y-bioquimica',
    codigo: 'ICR',
    pesos: { R: 0.6, I: 0.9, A: 0.2, S: 0.45, E: 0.4, C: 0.65 },
  },
  // Medicina Veterinaria: Ciencia aplicada a animales; trabajo práctico
  {
    slug: 'medicina-veterinaria',
    codigo: 'IRS',
    pesos: { R: 0.8, I: 0.85, A: 0.2, S: 0.5, E: 0.3, C: 0.35 },
  },
  // Psicología: Ayudar y comprender a las personas con base científica
  { slug: 'psicologia', codigo: 'SIA', pesos: { R: 0.2, I: 0.8, A: 0.5, S: 0.9, E: 0.4, C: 0.3 } },
  // Derecho: Argumentar y defender; normas y procedimientos
  { slug: 'derecho', codigo: 'ESC', pesos: { R: 0.1, I: 0.5, A: 0.3, S: 0.65, E: 0.9, C: 0.6 } },
  // Ciencias de la Comunicación: Crear contenidos, persuadir y conectar con el público
  {
    slug: 'ciencias-de-la-comunicacion',
    codigo: 'AES',
    pesos: { R: 0.2, I: 0.4, A: 0.85, S: 0.7, E: 0.75, C: 0.3 },
  },
  // Antropología Social: Investigar culturas y comunidades
  {
    slug: 'antropologia-social',
    codigo: 'ISA',
    pesos: { R: 0.3, I: 0.85, A: 0.6, S: 0.75, E: 0.3, C: 0.3 },
  },
  // Arqueología e Historia: Investigación, excavación y patrimonio
  {
    slug: 'arqueologia-e-historia',
    codigo: 'IRA',
    pesos: { R: 0.6, I: 0.85, A: 0.55, S: 0.4, E: 0.2, C: 0.45 },
  },
  // Trabajo Social: Acompañar a personas y gestionar programas sociales
  {
    slug: 'trabajo-social',
    codigo: 'SEI',
    pesos: { R: 0.2, I: 0.45, A: 0.3, S: 0.95, E: 0.6, C: 0.4 },
  },
  // Economía: Análisis de datos y decisiones económicas
  { slug: 'economia', codigo: 'IEC', pesos: { R: 0.15, I: 0.8, A: 0.2, S: 0.35, E: 0.75, C: 0.7 } },
  // Contabilidad y Auditoría: Registros precisos, normas y control
  {
    slug: 'contabilidad-y-auditoria',
    codigo: 'CEI',
    pesos: { R: 0.2, I: 0.5, A: 0.1, S: 0.3, E: 0.6, C: 0.95 },
  },
  // Administración de Empresas: Liderar, organizar y gestionar recursos
  {
    slug: 'administracion-de-empresas',
    codigo: 'ECS',
    pesos: { R: 0.2, I: 0.4, A: 0.3, S: 0.55, E: 0.9, C: 0.75 },
  },
  // Educación Inicial: Enseñar a niños pequeños con creatividad
  {
    slug: 'educacion-inicial',
    codigo: 'SAE',
    pesos: { R: 0.25, I: 0.3, A: 0.7, S: 0.95, E: 0.4, C: 0.35 },
  },
  // Educación Primaria: Enseñar y acompañar a niños
  {
    slug: 'educacion-primaria',
    codigo: 'SAE',
    pesos: { R: 0.25, I: 0.35, A: 0.55, S: 0.95, E: 0.45, C: 0.4 },
  },
  // Educación Secundaria: Enseñar una especialidad a adolescentes
  {
    slug: 'educacion-secundaria',
    codigo: 'SIE',
    pesos: { R: 0.25, I: 0.6, A: 0.45, S: 0.9, E: 0.5, C: 0.4 },
  },
  // Educación Física: Enseñanza activa, deporte y trabajo con el cuerpo
  {
    slug: 'educacion-fisica',
    codigo: 'SRE',
    pesos: { R: 0.8, I: 0.25, A: 0.3, S: 0.85, E: 0.55, C: 0.3 },
  },
];
