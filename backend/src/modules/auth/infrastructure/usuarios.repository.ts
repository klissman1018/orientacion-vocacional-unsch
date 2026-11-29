import { Injectable } from '@nestjs/common';
import {
  type EstadoCuenta,
  type Perfil,
  Prisma,
  type Rol,
  type Universidad,
  type Usuario,
} from '@prisma/client';
import { PrismaService } from '../../../shared/prisma/prisma.service';

type Cliente = PrismaService | Prisma.TransactionClient;

export type UsuarioConPerfil = Usuario & {
  perfil: Perfil | null;
  universidad: Pick<Universidad, 'id' | 'slug' | 'nombre'>;
};

export interface DatosNuevoUsuario {
  universidadId: string;
  /** Ya normalizado. */
  email: string;
  passwordHash: string;
  rol: Rol;
  /** `null` para el personal creado por un administrador. */
  anioNacimiento: number | null;
  debeCambiarPassword?: boolean;
  /** Solo para el personal: el registro deja el perfil vacío. */
  nombres?: string | null;
  apellidos?: string | null;
}

/** Fila del listado del administrador: sin preferencias, año, colegio ni consentimientos (FR-021). */
export interface UsuarioListado {
  id: string;
  email: string;
  nombres: string | null;
  apellidos: string | null;
  rol: Rol;
  estado: EstadoCuenta;
  createdAt: Date;
  ultimoAcceso: Date | null;
}

export interface FiltrosListado {
  /** Correo o nombre, ya recortado (≥ 2 caracteres). */
  q?: string;
  rol?: Rol;
  estado?: Exclude<EstadoCuenta, 'anonimizada'>;
}

/** Escapa `%`, `_` y `\` para usar el texto tal cual dentro de un `ILIKE`. */
const escaparLike = (texto: string) => texto.replace(/[\\%_]/g, (c) => `\\${c}`);

const INCLUIR = {
  perfil: true,
  universidad: { select: { id: true, slug: true, nombre: true } },
} as const;

@Injectable()
export class UsuariosRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Crea el usuario con su perfil (vacío salvo el año de nacimiento). Úsalo dentro de una transacción. */
  crearConPerfil(cliente: Cliente, datos: DatosNuevoUsuario): Promise<UsuarioConPerfil> {
    return cliente.usuario.create({
      data: {
        universidadId: datos.universidadId,
        email: datos.email,
        passwordHash: datos.passwordHash,
        rol: datos.rol,
        debeCambiarPassword: datos.debeCambiarPassword ?? false,
        perfil: {
          create: {
            anioNacimiento: datos.anioNacimiento,
            nombres: datos.nombres ?? null,
            apellidos: datos.apellidos ?? null,
          },
        },
      },
      include: INCLUIR,
    });
  }

  /** Por correo ya normalizado. Las cuentas anonimizadas tienen el correo en `NULL` y no aparecen. */
  buscarPorEmail(email: string): Promise<UsuarioConPerfil | null> {
    return this.prisma.usuario.findUnique({ where: { email }, include: INCLUIR });
  }

  buscarPorId(id: string): Promise<UsuarioConPerfil | null> {
    return this.prisma.usuario.findUnique({ where: { id }, include: INCLUIR });
  }

  /** `ultimo_acceso = now()` tras un inicio de sesión exitoso. */
  async registrarAcceso(id: string): Promise<void> {
    await this.prisma.usuario.update({ where: { id }, data: { ultimoAcceso: new Date() } });
  }

  async cambiarRol(cliente: Cliente, id: string, rol: Rol): Promise<void> {
    await cliente.usuario.update({ where: { id }, data: { rol } });
  }

  /** Nuevo hash de contraseña; apaga `debe_cambiar_password`. */
  async actualizarPassword(cliente: Cliente, id: string, passwordHash: string): Promise<void> {
    await cliente.usuario.update({
      where: { id },
      data: { passwordHash, debeCambiarPassword: false },
    });
  }

  /** Usuario de **esa** universidad (aislamiento por tenant, FR-034), o `null`. */
  buscarEnUniversidad(
    id: string,
    universidadId: string,
    cliente: Cliente = this.prisma,
  ): Promise<UsuarioConPerfil | null> {
    return cliente.usuario.findFirst({ where: { id, universidadId }, include: INCLUIR });
  }

  /**
   * Listado del administrador: excluye las anonimizadas; `q` busca por correo o por nombre
   * completo con `ILIKE` (los índices trigram `usuarios_email_trgm_idx` y
   * `perfiles_nombre_completo_trgm_idx` lo aceleran). Orden: más nuevas primero.
   */
  async listarParaAdmin(
    universidadId: string,
    filtros: FiltrosListado,
    pagina: number,
    tamano: number,
  ): Promise<{ items: UsuarioListado[]; total: number }> {
    const condiciones: Prisma.Sql[] = [
      Prisma.sql`u.universidad_id = ${universidadId}::uuid`,
      Prisma.sql`u.estado <> 'anonimizada'`,
    ];
    if (filtros.rol) condiciones.push(Prisma.sql`u.rol = ${filtros.rol}::"Rol"`);
    if (filtros.estado) {
      condiciones.push(Prisma.sql`u.estado = ${filtros.estado}::"EstadoCuenta"`);
    }
    if (filtros.q) {
      const patron = `%${escaparLike(filtros.q)}%`;
      condiciones.push(Prisma.sql`(
        u.email ILIKE ${patron}
        OR (coalesce(p.nombres, '') || ' ' || coalesce(p.apellidos, '')) ILIKE ${patron}
      )`);
    }
    const donde = Prisma.join(condiciones, ' AND ');

    const [items, [{ total }]] = await Promise.all([
      this.prisma.$queryRaw<UsuarioListado[]>`
        SELECT u.id, u.email, p.nombres, p.apellidos, u.rol, u.estado,
               u.created_at AS "createdAt", u.ultimo_acceso AS "ultimoAcceso"
        FROM usuarios u
        LEFT JOIN perfiles p ON p.usuario_id = u.id
        WHERE ${donde}
        ORDER BY u.created_at DESC, u.id DESC
        LIMIT ${tamano} OFFSET ${(pagina - 1) * tamano}`,
      this.prisma.$queryRaw<{ total: number }[]>`
        SELECT count(*)::int AS total
        FROM usuarios u
        LEFT JOIN perfiles p ON p.usuario_id = u.id
        WHERE ${donde}`,
    ]);
    return { items, total };
  }

  /**
   * Bloquea (`FOR UPDATE`) los administradores activos de la universidad y devuelve sus ids.
   * Una segunda transacción que llegue a la vez espera, y al seguir ya no ve a quien se suspendió.
   */
  async bloquearAdministradoresActivos(
    tx: Prisma.TransactionClient,
    universidadId: string,
  ): Promise<string[]> {
    const filas = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM usuarios
      WHERE universidad_id = ${universidadId}::uuid AND rol = 'administrador' AND estado = 'activa'
      FOR UPDATE`;
    return filas.map((f) => f.id);
  }

  /**
   * Bloquea (`FOR UPDATE`) la fila del usuario y devuelve su estado actual. Así la solicitud, la
   * cancelación y la anonimización de una misma cuenta no se pisan (data-model, concurrencia).
   */
  async bloquearPorId(
    tx: Prisma.TransactionClient,
    id: string,
  ): Promise<{ id: string; universidadId: string; rol: Rol; estado: EstadoCuenta } | null> {
    const [fila] = await tx.$queryRaw<
      { id: string; universidadId: string; rol: Rol; estado: EstadoCuenta }[]
    >`
      SELECT id, universidad_id AS "universidadId", rol, estado
      FROM usuarios WHERE id = ${id}::uuid
      FOR UPDATE`;
    return fila ?? null;
  }

  /** `pendiente_eliminacion` con sus fechas (FR-031). */
  async marcarPendienteEliminacion(
    cliente: Cliente,
    id: string,
    solicitadaAt: Date,
    anonimizarDesde: Date,
  ): Promise<void> {
    await cliente.usuario.update({
      where: { id },
      data: {
        estado: 'pendiente_eliminacion',
        eliminacionSolicitadaAt: solicitadaAt,
        anonimizarDesde,
      },
    });
  }

  /** Vuelve a `activa` y limpia las fechas de la eliminación (FR-031a). */
  async cancelarEliminacion(cliente: Cliente, id: string): Promise<void> {
    await cliente.usuario.update({
      where: { id },
      data: { estado: 'activa', eliminacionSolicitadaAt: null, anonimizarDesde: null },
    });
  }

  async actualizarEstado(cliente: Cliente, id: string, estado: EstadoCuenta): Promise<void> {
    await cliente.usuario.update({ where: { id }, data: { estado } });
  }

  /** Contraseña temporal asignada por un administrador: obliga a cambiarla (R-14). */
  async asignarPasswordTemporal(cliente: Cliente, id: string, passwordHash: string): Promise<void> {
    await cliente.usuario.update({
      where: { id },
      data: { passwordHash, debeCambiarPassword: true },
    });
  }
}
