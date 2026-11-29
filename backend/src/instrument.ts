// Se importa antes que cualquier otro módulo en main.ts y worker.ts: carga y valida la
// configuración y activa Sentry antes de que se carguen Nest y Express.
import { obtenerConfiguracion } from './shared/config/configuracion';
import { iniciarSentry } from './shared/observabilidad/sentry';

const config = obtenerConfiguracion();
iniciarSentry(config.SENTRY_DSN, config.NODE_ENV);
