import { isIP } from 'node:net';

/**
 * Normaliza la IP que entrega Express (`::ffff:1.2.3.4` → `1.2.3.4`) y descarta lo que no sea una
 * IP, para guardarla en columnas `inet` (consentimientos y auditoría).
 */
export function ipValida(ip: string | null | undefined): string | null {
  if (!ip) return null;
  const limpia = ip.startsWith('::ffff:') ? ip.slice(7) : ip;
  return isIP(limpia) ? limpia : null;
}
