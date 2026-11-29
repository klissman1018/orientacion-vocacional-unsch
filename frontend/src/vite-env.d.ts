/// <reference types="vite/client" />

/** Variables de Vite del frontend (solo las de prefijo `VITE_` llegan al bundle; son públicas). */
interface ImportMetaEnv {
  /** Solo en desarrollo: sobrescribe la API (ver `shared/config/entorno.ts`). */
  readonly VITE_API_URL?: string;
  /** SHA del commit compilado; lo fija `deploy.yml`. */
  readonly VITE_APP_VERSION?: string;
  /** DSN público de Sentry del proyecto `impulsov-web`. */
  readonly VITE_SENTRY_DSN?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
