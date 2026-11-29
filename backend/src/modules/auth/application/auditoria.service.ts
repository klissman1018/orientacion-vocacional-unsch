import { isIP } from 'node:net';
import { Injectable } from '@nestjs/common';
import type { AccionAuditoria, Prisma } from '@prisma/client';
import { obtenerContexto } from '../../../shared/tenant/contexto-peticion';
import { AuditoriaRepository, type ClienteAuditoria } from '../infrastructure/auditoria.repository';

export interface DatosAuditoria {
  /** Actor. Por defecto, el usuario autenticado de la petición. */
  usuarioId?: string | null;
  /** Universidad. Por defecto, la de la petición. */
  universidadId?: string | null;
  entidad?: string;
  /** Usuario afectado, en las acciones del administrador. */
  entidadId?: string;
  cambios?: Prisma.InputJsonObject;
}

/**
 * Claves prohibidas en `cambios`, a cualquier profundidad: la auditoría nunca guarda contraseñas,
 * correos ni nombres (data-model). `emailHash` sí se permite, porque no identifica a nadie.
 */
const CLAVES_PROHIBIDAS = new Set([
  'email',
  'emailtutor',
  'password',
  'passwordhash',
  'passwordtemporal',
  'nombres',
  'apellidos',
]);

export class DatoPersonalEnAuditoriaError extends Error {
  constructor(clave: string) {
    super(`La auditoría no admite la clave "${clave}" en cambios.`);
  }
}

function buscarClaveProhibida(valor: unknown): string | undefined {
  if (Array.isArray(valor)) {
    for (const elemento of valor) {
      const encontrada = buscarClaveProhibida(elemento);
      if (encontrada) return encontrada;
    }
    return undefined;
  }
  if (valor === null || typeof valor !== 'object') return undefined;
  for (const [clave, interior] of Object.entries(valor)) {
    if (CLAVES_PROHIBIDAS.has(clave.toLowerCase())) return clave;
    const encontrada = buscarClaveProhibida(interior);
    if (encontrada) return encontrada;
  }
  return undefined;
}

/** Normaliza la IP de Express (`::ffff:1.2.3.4`) y descarta valores que no son una IP. */
function ipValida(ip: string | undefined): string | null {
  if (!ip) return null;
  const limpia = ip.startsWith('::ffff:') ? ip.slice(7) : ip;
  return isIP(limpia) ? limpia : null;
}

/** Registro de eventos de seguridad y administración (FR-017). */
@Injectable()
export class AuditoriaService {
  constructor(private readonly repositorio: AuditoriaRepository) {}

  /**
   * Inserta un evento con la universidad, la IP y el requestId de la petición en curso.
   * Pasa `cliente` para registrarlo dentro de la misma transacción que la operación.
   */
  async registrar(
    accion: AccionAuditoria,
    datos: DatosAuditoria = {},
    cliente?: ClienteAuditoria,
  ): Promise<void> {
    const cambios = datos.cambios ?? {};
    const prohibida = buscarClaveProhibida(cambios);
    if (prohibida) throw new DatoPersonalEnAuditoriaError(prohibida);

    const contexto = obtenerContexto();
    await this.repositorio.insertar(
      {
        accion,
        universidadId: datos.universidadId ?? contexto.universidadId ?? null,
        usuarioId: datos.usuarioId !== undefined ? datos.usuarioId : (contexto.usuarioId ?? null),
        entidad: datos.entidad ?? null,
        entidadId: datos.entidadId ?? null,
        cambios,
        ip: ipValida(contexto.ip),
        requestId: contexto.requestId ?? null,
      },
      cliente,
    );
  }
}
