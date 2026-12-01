/**
 * Entorno en el que corre la aplicación (F02, research R-02). La misma compilación se despliega
 * en staging y en producción, así que la URL de la API no se fija al compilar: se elige por el
 * dominio en el que se abrió la página.
 */
export type NombreEntorno = 'produccion' | 'staging' | 'local';

export interface Entorno {
  nombre: NombreEntorno;
  /** Base de la API (`/api/v1` va por el proxy de Vite en desarrollo, `vite preview` y E2E). */
  baseApi: string;
  /** SHA del commit compilado (`VITE_APP_VERSION`); sin definir en desarrollo. */
  version: string | undefined;
}

/** Variables de Vite que intervienen (subconjunto de `import.meta.env`). */
export interface VariablesVite {
  DEV: boolean;
  VITE_API_URL?: string;
  VITE_APP_VERSION?: string;
}

const DESPLIEGUES: Record<string, { nombre: Exclude<NombreEntorno, 'local'>; baseApi: string }> = {
  'impulsov.com': { nombre: 'produccion', baseApi: 'https://api.impulsov.com/api/v1' },
  'staging.impulsov.com': { nombre: 'staging', baseApi: 'https://api-staging.impulsov.com/api/v1' },
};

/**
 * - `impulsov.com` → producción; `staging.impulsov.com` → staging (coincidencia exacta del host).
 * - Cualquier otro host → `local`, con `/api/v1`. `www` nunca llega aquí: el borde lo redirige.
 * - `VITE_API_URL` solo sobrescribe la API en desarrollo (`vite dev`), nunca en una compilación.
 */
export function resolverEntorno(hostname: string, variables: VariablesVite): Entorno {
  const version = variables.VITE_APP_VERSION || undefined;
  const desplegado = DESPLIEGUES[hostname.toLowerCase()];
  if (desplegado) return { ...desplegado, version };
  const baseApi = (variables.DEV && variables.VITE_API_URL) || '/api/v1';
  return { nombre: 'local', baseApi, version };
}

/** Entorno de esta página. */
export const ENTORNO: Entorno = resolverEntorno(
  typeof location === 'undefined' ? 'localhost' : location.hostname,
  import.meta.env,
);
