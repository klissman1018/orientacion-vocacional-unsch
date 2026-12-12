import 'reflect-metadata';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { plainToInstance, Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
  MinLength,
  validateSync,
} from 'class-validator';

export const ENTORNOS = ['development', 'test', 'loadtest', 'production'] as const;
export type Entorno = (typeof ENTORNOS)[number];

const aBooleano = ({ value }: { value: unknown }): unknown => {
  if (typeof value === 'boolean') return value;
  if (typeof value !== 'string') return value;
  const v = value.trim().toLowerCase();
  if (v === 'true' || v === '1') return true;
  if (v === 'false' || v === '0' || v === '') return false;
  return value;
};

const vacioAIndefinido = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

const aLista = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string'
    ? value
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean)
    : value;

/**
 * Variables de entorno validadas al arrancar (12-factor). Los nombres coinciden con `.env.example`.
 * Se inyecta por su clase: `constructor(private readonly config: Configuracion)`.
 */
export class Configuracion {
  // --- Base ---
  @IsIn(ENTORNOS)
  NODE_ENV: Entorno = 'development';

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65535)
  PORT = 3000;

  @IsString()
  @Matches(/^postgres(ql)?:\/\//, { message: 'DATABASE_URL debe ser una URL postgresql://' })
  DATABASE_URL!: string;

  @IsString()
  @Matches(/^rediss?:\/\//, { message: 'REDIS_URL debe ser una URL redis:// o rediss://' })
  REDIS_URL!: string;

  @Transform(aLista)
  @IsString({ each: true })
  CORS_ORIGINS: string[] = [];

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(10)
  TRUST_PROXY_HOPS = 0;

  // --- Borde (F02, research R-11) ---
  /** Valores aceptados de `X-Origen-Borde`; dos, separados por coma, durante una rotación. */
  @Transform(aLista)
  @IsString({ each: true })
  @MinLength(32, {
    each: true,
    message: 'ORIGEN_BORDE_SECRETO: cada valor debe tener 32 caracteres o más',
  })
  ORIGEN_BORDE_SECRETO: string[] = [];

  /** Cabecera con la IP real del cliente (`cf-connecting-ip`); solo vale con un origen de borde válido. */
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() || undefined : value,
  )
  @IsOptional()
  @IsString()
  @Matches(/^[a-z0-9-]+$/, { message: 'IP_CLIENTE_CABECERA debe ser un nombre de cabecera' })
  IP_CLIENTE_CABECERA?: string;

  // --- Límites de la API (F02, research R-12) ---
  /** Registros por minuto por IP en `POST /auth/registro`: un aula detrás de una sola IP cabe. */
  @Type(() => Number)
  @IsInt({ message: 'LIMITE_REGISTRO_IP_MIN debe ser un entero' })
  @Min(1, { message: 'LIMITE_REGISTRO_IP_MIN debe estar entre 1 y 1000' })
  @Max(1000, { message: 'LIMITE_REGISTRO_IP_MIN debe estar entre 1 y 1000' })
  LIMITE_REGISTRO_IP_MIN = 60;

  // --- Tokens y contraseñas ---
  @IsString({ message: 'JWT_SECRET es obligatorio' })
  @MinLength(32, { message: 'JWT_SECRET debe tener 32 caracteres o más' })
  JWT_SECRET!: string;

  @Type(() => Number)
  @IsInt()
  @Min(60)
  JWT_ACCESS_TTL = 900;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  REFRESH_TTL_DIAS = 7;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  REFRESH_FAMILIA_MAX_DIAS = 30;

  @Transform(aBooleano)
  @IsBoolean()
  COOKIE_SECURE = true;

  @Type(() => Number)
  @IsInt()
  @Min(4)
  @Max(15)
  BCRYPT_COST = 12;

  // --- Bloqueo por intentos y eliminación ---
  @Type(() => Number)
  @IsInt()
  @Min(1)
  LOGIN_PAR_MAX = 5;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  LOGIN_IP_MAX = 20;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  LOGIN_EMAIL_MAX_HORA = 50;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  LOGIN_BLOQUEO_SEG = 900;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  LOGIN_RETRASO_MS = 2000;

  @Transform(aBooleano)
  @IsBoolean()
  LOGIN_LOCK_DISABLED = false;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  GRACIA_ELIMINACION_DIAS = 7;

  // --- Universidad ---
  @IsString()
  @Matches(/^[a-z0-9-]{2,40}$/, { message: 'UNIVERSIDAD_POR_DEFECTO debe ser un slug' })
  UNIVERSIDAD_POR_DEFECTO = 'unsch';

  // --- Observabilidad y documentación ---
  @Transform(vacioAIndefinido)
  @IsOptional()
  @IsString()
  SENTRY_DSN?: string;

  /** Entorno de Sentry (`produccion` o `staging`); por defecto, `NODE_ENV`. */
  @Transform(vacioAIndefinido)
  @IsOptional()
  @IsString()
  @Matches(/^[a-z0-9-]{2,40}$/, { message: 'SENTRY_ENVIRONMENT debe ser un slug' })
  SENTRY_ENVIRONMENT?: string;

  /** Versión desplegada (SHA del commit), fijada en la imagen con `--build-arg APP_VERSION`. */
  @Transform(vacioAIndefinido)
  @IsOptional()
  @IsString()
  APP_VERSION?: string;

  @Transform(vacioAIndefinido)
  @IsOptional()
  @IsString()
  @MinLength(16, { message: 'METRICS_TOKEN debe tener 16 caracteres o más' })
  METRICS_TOKEN?: string;

  @Transform(aBooleano)
  @IsBoolean()
  SWAGGER_HABILITADO = false;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65535)
  WORKER_HEALTH_PORT = 3001;

  /** Minutos sin trabajos tras los que el worker de staging termina (R-08); vacío, nunca. */
  @Transform(vacioAIndefinido)
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'WORKER_REPOSO_MIN debe ser un entero' })
  @Min(1, { message: 'WORKER_REPOSO_MIN debe ser 1 o más' })
  WORKER_REPOSO_MIN?: number;

  /** Heartbeat del worker en Better Stack (R-15); vacío, sin heartbeat. */
  @Transform(vacioAIndefinido)
  @IsOptional()
  @IsString()
  @Matches(/^https:\/\/\S+$/, { message: 'WORKER_HEARTBEAT_URL debe ser una URL https://' })
  WORKER_HEARTBEAT_URL?: string;

  get esProduccion(): boolean {
    return this.NODE_ENV === 'production';
  }
}

const OBLIGATORIAS = new Set(['DATABASE_URL', 'REDIS_URL', 'JWT_SECRET']);
const CLAVES: readonly (keyof Configuracion)[] = [
  'NODE_ENV',
  'PORT',
  'DATABASE_URL',
  'REDIS_URL',
  'CORS_ORIGINS',
  'TRUST_PROXY_HOPS',
  'ORIGEN_BORDE_SECRETO',
  'IP_CLIENTE_CABECERA',
  'LIMITE_REGISTRO_IP_MIN',
  'JWT_SECRET',
  'JWT_ACCESS_TTL',
  'REFRESH_TTL_DIAS',
  'REFRESH_FAMILIA_MAX_DIAS',
  'COOKIE_SECURE',
  'BCRYPT_COST',
  'LOGIN_PAR_MAX',
  'LOGIN_IP_MAX',
  'LOGIN_EMAIL_MAX_HORA',
  'LOGIN_BLOQUEO_SEG',
  'LOGIN_RETRASO_MS',
  'LOGIN_LOCK_DISABLED',
  'GRACIA_ELIMINACION_DIAS',
  'UNIVERSIDAD_POR_DEFECTO',
  'SENTRY_DSN',
  'SENTRY_ENVIRONMENT',
  'APP_VERSION',
  'METRICS_TOKEN',
  'SWAGGER_HABILITADO',
  'WORKER_HEALTH_PORT',
  'WORKER_REPOSO_MIN',
  'WORKER_HEARTBEAT_URL',
];

/**
 * Combinaciones peligrosas que la API se niega a aceptar (revisión de seguridad, T165):
 * - el bloqueo por intentos solo se desactiva en la prueba de carga;
 * - en producción, la cookie del refresh siempre es Secure y CORS tiene orígenes explícitos;
 * - CORS nunca acepta `*` (con credenciales, cualquier sitio podría leer las respuestas).
 * F02 (contracts/variables-y-secretos.md §7):
 * - en producción, la API solo atiende al borde (`ORIGEN_BORDE_SECRETO`) y toma la IP del
 *   cliente de su cabecera (`IP_CLIENTE_CABECERA`);
 * - esa cabecera nunca se usa sin el secreto de origen, porque cualquiera podría enviarla;
 * - el worker de producción nunca se detiene por inactividad;
 * - el perfil `loadtest` (que confía en `X-Forwarded-For` para la IP del cliente y permite
 *   desactivar el bloqueo por intentos) es imposible en producción: se rechaza con
 *   `SENTRY_ENVIRONMENT=produccion` o en el entorno `production` de Railway
 *   (`RAILWAY_ENVIRONMENT_NAME`, que Railway inyecta en cada servicio).
 */
function reglasDeSeguridad(config: Configuracion, entorno: Record<string, unknown>): string[] {
  const mensajes: string[] = [];
  if (
    config.NODE_ENV === 'loadtest' &&
    (config.SENTRY_ENVIRONMENT === 'produccion' ||
      entorno.RAILWAY_ENVIRONMENT_NAME === 'production')
  ) {
    mensajes.push(
      'NODE_ENV=loadtest está prohibido en producción (SENTRY_ENVIRONMENT=produccion o Railway production)',
    );
  }
  if (config.LOGIN_LOCK_DISABLED && config.NODE_ENV !== 'loadtest') {
    mensajes.push(
      `LOGIN_LOCK_DISABLED=true solo se permite con NODE_ENV=loadtest (está prohibido con NODE_ENV=${config.NODE_ENV})`,
    );
  }
  if (Array.isArray(config.CORS_ORIGINS) && config.CORS_ORIGINS.includes('*')) {
    mensajes.push('CORS_ORIGINS no puede contener "*": indica los orígenes uno por uno');
  }
  const conBorde =
    Array.isArray(config.ORIGEN_BORDE_SECRETO) && config.ORIGEN_BORDE_SECRETO.length > 0;
  if (config.IP_CLIENTE_CABECERA && !conBorde) {
    mensajes.push(
      'IP_CLIENTE_CABECERA requiere ORIGEN_BORDE_SECRETO: sin él, cualquiera podría falsear la IP',
    );
  }
  if (config.WORKER_REPOSO_MIN !== undefined && config.SENTRY_ENVIRONMENT === 'produccion') {
    mensajes.push('WORKER_REPOSO_MIN está prohibido en producción (SENTRY_ENVIRONMENT=produccion)');
  }
  if (config.esProduccion) {
    if (!config.COOKIE_SECURE) mensajes.push('COOKIE_SECURE=false está prohibido en producción');
    if (!config.CORS_ORIGINS?.length) {
      mensajes.push('CORS_ORIGINS es obligatorio en producción');
    }
    if (!conBorde) mensajes.push('ORIGEN_BORDE_SECRETO es obligatorio en producción');
    if (!config.IP_CLIENTE_CABECERA) {
      mensajes.push('IP_CLIENTE_CABECERA es obligatoria en producción (cf-connecting-ip)');
    }
  }
  return mensajes;
}

/** Valida un objeto de entorno y devuelve la configuración tipada; lanza un error con todos los fallos. */
export function validarConfiguracion(entorno: Record<string, unknown>): Configuracion {
  // Solo se toman las claves declaradas. Un valor vacío usa el valor por defecto, salvo en las
  // obligatorias, donde vacío cuenta como ausente y falla la validación.
  const plano: Record<string, unknown> = {};
  for (const clave of CLAVES) {
    const valor = entorno[clave];
    if (valor === undefined) continue;
    if (valor === '' && !OBLIGATORIAS.has(clave)) continue;
    plano[clave] = valor === '' ? undefined : valor;
  }

  const config = plainToInstance(Configuracion, plano, { exposeDefaultValues: true });
  const errores = validateSync(config, { whitelist: true });
  const mensajes = errores.flatMap((e) => Object.values(e.constraints ?? {}));

  mensajes.push(...reglasDeSeguridad(config, entorno));

  if (mensajes.length > 0) {
    throw new Error(`Configuración inválida:\n- ${mensajes.join('\n- ')}`);
  }
  return config;
}

/**
 * Carga el `.env` de la raíz del monorepo si existe (en local). No sobrescribe variables ya
 * definidas, así que en contenedores y en la CI mandan las del entorno.
 */
export function cargarArchivoEnv(ruta = resolve(__dirname, '..', '..', '..', '..', '.env')): void {
  if (existsSync(ruta)) process.loadEnvFile(ruta);
}

let configuracionCargada: Configuracion | undefined;

/** Configuración del proceso (se valida una sola vez). */
export function obtenerConfiguracion(): Configuracion {
  if (!configuracionCargada) {
    cargarArchivoEnv();
    configuracionCargada = validarConfiguracion(process.env);
  }
  return configuracionCargada;
}
