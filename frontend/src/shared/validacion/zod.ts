import { z } from 'zod';

/**
 * Zod para el frontend: impórtalo desde aquí, no desde 'zod' (lo exige ESLint).
 *
 * La CSP del frontend prohíbe `eval` (T066, contracts/borde-cloudflare.md §6). Sin `jitless`,
 * Zod 4 comprueba si puede compilar validadores con `new Function('')`: lo captura y sigue, pero
 * el navegador registra una violación de la CSP en cada formulario. Con `jitless` no lo intenta.
 */
z.config({ jitless: true });

export { z };
