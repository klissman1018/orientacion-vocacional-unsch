/** Errores de la API en formato Problem Details (RFC 9457, contracts/api-v1.md). */
export interface ErrorDeCampo {
  campo: string;
  mensaje: string;
}

/** Código cuando no hubo respuesta (sin conexión, DNS, CORS): lo usa el reintento de Query. */
export const CODIGO_RED = 'red';

export class ErrorApi extends Error {
  readonly code: string;
  /** 0 si no hubo respuesta del servidor. */
  readonly status: number;
  readonly errors: ErrorDeCampo[];
  readonly requestId?: string;
  /** Segundos de `Retry-After` (bloqueo por intentos, 503). */
  readonly retryAfter?: number;
  /** Extensiones del problema (campos adicionales del cuerpo). */
  readonly extra: Record<string, unknown>;

  constructor(datos: {
    code: string;
    status: number;
    detail?: string;
    errors?: ErrorDeCampo[];
    requestId?: string;
    retryAfter?: number;
    extra?: Record<string, unknown>;
  }) {
    super(datos.detail ?? datos.code);
    this.name = 'ErrorApi';
    this.code = datos.code;
    this.status = datos.status;
    this.errors = datos.errors ?? [];
    this.requestId = datos.requestId;
    this.retryAfter = datos.retryAfter;
    this.extra = datos.extra ?? {};
  }

  get esDeRed(): boolean {
    return this.status === 0;
  }

  /** Error del servidor o de red: vale la pena reintentar. */
  get esTransitorio(): boolean {
    return this.status === 0 || this.status >= 500;
  }

  /** Mensaje del campo indicado (para mostrarlo bajo el campo del formulario). */
  errorDe(campo: string): string | undefined {
    return this.errors.find((e) => e.campo === campo)?.mensaje;
  }
}

function esErrorDeCampo(valor: unknown): valor is ErrorDeCampo {
  return (
    typeof valor === 'object' &&
    valor !== null &&
    typeof (valor as ErrorDeCampo).campo === 'string' &&
    typeof (valor as ErrorDeCampo).mensaje === 'string'
  );
}

const CLAVES_ESTANDAR = new Set([
  'type',
  'title',
  'status',
  'detail',
  'instance',
  'requestId',
  'code',
  'errors',
]);

/** Convierte una respuesta no exitosa en `ErrorApi`, aunque el cuerpo no sea Problem Details. */
export async function errorDesdeRespuesta(respuesta: Response): Promise<ErrorApi> {
  let cuerpo: Record<string, unknown> = {};
  try {
    const texto = await respuesta.text();
    if (texto) cuerpo = JSON.parse(texto) as Record<string, unknown>;
  } catch {
    cuerpo = {};
  }

  const retry = Number(respuesta.headers.get('Retry-After'));
  const extra = Object.fromEntries(
    Object.entries(cuerpo).filter(([clave]) => !CLAVES_ESTANDAR.has(clave)),
  );

  return new ErrorApi({
    code: typeof cuerpo.code === 'string' ? cuerpo.code : `http_${respuesta.status}`,
    status: respuesta.status,
    detail: typeof cuerpo.detail === 'string' ? cuerpo.detail : undefined,
    errors: Array.isArray(cuerpo.errors) ? cuerpo.errors.filter(esErrorDeCampo) : [],
    requestId:
      typeof cuerpo.requestId === 'string'
        ? cuerpo.requestId
        : (respuesta.headers.get('X-Request-Id') ?? undefined),
    retryAfter: Number.isFinite(retry) && retry > 0 ? retry : undefined,
    extra,
  });
}

export function errorDeRed(causa: unknown): ErrorApi {
  return new ErrorApi({
    code: CODIGO_RED,
    status: 0,
    detail: causa instanceof Error ? causa.message : 'Sin conexión',
  });
}
