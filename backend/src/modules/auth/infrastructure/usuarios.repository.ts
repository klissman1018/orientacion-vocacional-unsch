import { Injectable } from '@nestjs/common';
import type { Perfil, Prisma, Rol, Universidad, Usuario } from '@prisma/client';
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
}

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
        perfil: { create: { anioNacimiento: datos.anioNacimiento } },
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
}
