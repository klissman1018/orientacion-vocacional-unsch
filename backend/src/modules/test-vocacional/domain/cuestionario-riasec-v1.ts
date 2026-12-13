/**
 * Cuestionario RIASEC v1 (F05b, specs/003-test-riasec). Elaboración propia basada en la teoría
 * de Holland: ningún ítem se copió ni se parafraseó de inventarios con derechos (SDS, Strong,
 * O*NET Interest Profiler). Sin validación psicométrica: el resultado es orientativo.
 *
 * Los ítems van intercalados: cada bloque de 6 tiene uno de cada dimensión, en el orden R-I-A-S-E-C.
 * Cambiar un texto o el orden exige una versión nueva (`riasec-v2`): los resultados guardados
 * conservan la versión con la que se respondieron.
 */

export const DIMENSIONES = ['R', 'I', 'A', 'S', 'E', 'C'] as const;
export type Dimension = (typeof DIMENSIONES)[number];

export interface ItemCuestionario {
  id: number;
  texto: string;
  dimension: Dimension;
}

export interface OpcionEscala {
  valor: number;
  texto: string;
}

export interface Cuestionario {
  version: string;
  escala: readonly OpcionEscala[];
  items: readonly ItemCuestionario[];
}

const TEXTOS: readonly string[] = [
  'Armar o reparar una bicicleta, un mueble o un aparato de la casa',
  'Hacer un experimento para descubrir por qué pasa algo',
  'Dibujar, pintar o diseñar un afiche',
  'Explicarle un tema a un compañero que no lo entiende',
  'Convencer a otras personas de apoyar una idea o un proyecto',
  'Llevar las cuentas del dinero de un grupo o de una actividad',

  'Trabajar al aire libre, en una chacra, un vivero o el campo',
  'Resolver problemas de matemáticas o acertijos de lógica difíciles',
  'Escribir cuentos, poemas o letras de canciones',
  'Escuchar a alguien que tiene un problema y darle un consejo',
  'Ser delegado de tu salón o liderar un grupo',
  'Ordenar y clasificar documentos, archivos o información',

  'Usar herramientas o máquinas para construir algo con tus manos',
  'Observar plantas, insectos o células con una lupa o un microscopio',
  'Tocar un instrumento, cantar o bailar en una presentación',
  'Participar como voluntario en actividades de tu comunidad',
  'Vender productos o empezar un pequeño negocio',
  'Revisar con cuidado que un trabajo no tenga errores antes de entregarlo',

  'Cuidar y atender animales',
  'Ver documentales o leer sobre ciencia, el cuerpo humano o el universo',
  'Actuar en una obra de teatro o grabar videos creativos',
  'Cuidar a personas enfermas o adultos mayores',
  'Hablar en público para presentar una propuesta',
  'Llenar tablas u hojas de cálculo con datos',

  'Instalar o revisar cables, tuberías o conexiones',
  'Analizar datos para encontrar la explicación de un problema',
  'Decorar un ambiente o imaginar cómo se vería una casa por dentro',
  'Enseñar o jugar con niños pequeños',
  'Organizar un evento, como una feria o una actividad pro fondos',
  'Seguir un procedimiento paso a paso, sin saltarte nada',

  'Medir un terreno o ayudar a levantar una construcción',
  'Investigar cómo se previenen o se curan las enfermedades',
  'Tomar fotografías o editar videos con un estilo propio',
  'Ayudar a que dos amigos que se pelearon se reconcilien',
  'Negociar para llegar a un buen acuerdo',
  'Planificar un horario o un presupuesto y cumplirlo',

  'Manejar o reparar vehículos o maquinaria',
  'Programar una computadora para que resuelva un problema',
  'Crear artesanías, como retablos, tejidos o cerámica',
  'Trabajar en equipo cuidando que todos se sientan incluidos',
  'Tomar decisiones importantes y responder por el resultado',
  'Llevar el inventario de los productos de una tienda o un almacén',
];

export const ITEMS_POR_DIMENSION = 7;
export const TOTAL_ITEMS = DIMENSIONES.length * ITEMS_POR_DIMENSION;
export const VALOR_MINIMO = 1;
export const VALOR_MAXIMO = 5;

export const CUESTIONARIO_RIASEC_V1: Cuestionario = Object.freeze({
  version: 'riasec-v1',
  escala: Object.freeze([
    { valor: 1, texto: 'No me gusta nada' },
    { valor: 2, texto: 'No me gusta' },
    { valor: 3, texto: 'Me da igual' },
    { valor: 4, texto: 'Me gusta' },
    { valor: 5, texto: 'Me encanta' },
  ]),
  items: Object.freeze(
    TEXTOS.map((texto, i) => ({
      id: i + 1,
      texto,
      dimension: DIMENSIONES[i % DIMENSIONES.length],
    })),
  ),
});

/** El cuestionario vigente. Las respuestas con otra versión se rechazan. */
export const CUESTIONARIO_VIGENTE = CUESTIONARIO_RIASEC_V1;
