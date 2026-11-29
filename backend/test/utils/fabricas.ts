import type { INestApplicationContext } from '@nestjs/common';
import type { EstadoCuenta, Rol, Usuario } from '@prisma/client';
import bcrypt from 'bcrypt';
import { v7 as uuidv7 } from 'uuid';
import { TokensService } from '../../src/modules/auth/application/tokens.service';
import { RefreshTokensRepository } from '../../src/modules/auth/infrastructure/refresh-tokens.repository';
import { NOMBRE_COOKIE_REFRESH } from '../../src/shared/auth/cookie-refresh';
import { PrismaService } from '../../src/shared/prisma/prisma.service';

export const PASSWORD_PRUEBAS = 'clave1234';
/** Costo bajo solo en las pruebas, para que crear usuarios sea rápido. */
const COSTO_BCRYPT_PRUEBAS = 4;

export interface OpcionesUsuario {
  rol?: Rol;
  estado?: EstadoCuenta;
  /** Año de nacimiento; `null` para el personal (orientador y administrador). */
  anio?: number | null;
  email?: string;
  password?: string;
  universidadId?: string;
  debeCambiarPassword?: boolean;
  /** Si es `false`, no acepta los documentos legales vigentes (quedan pendientes). */
  aceptarDocumentos?: boolean;
}

export interface UsuarioDePrueba {
  usuario: Usuario;
  password: string;
}

export interface SesionDePrueba extends UsuarioDePrueba {
  accessToken: string;
  /** Cabecera `Cookie` lista para Supertest: `rt=<token>`. */
  cookie: string;
  refreshToken: string;
  sid: string;
}

async function universidadPorDefecto(prisma: PrismaService): Promise<string> {
  const unsch = await prisma.universidad.findUniqueOrThrow({ where: { slug: 'unsch' } });
  return unsch.id;
}

/** Crea un usuario con perfil y, por defecto, con los documentos legales vigentes aceptados. */
export async function crearUsuario(
  app: INestApplicationContext,
  opciones: OpcionesUsuario = {},
): Promise<UsuarioDePrueba> {
  const prisma = app.get(PrismaService);
  const rol = opciones.rol ?? 'postulante';
  const esPersonal = rol === 'orientador' || rol === 'administrador';
  const password = opciones.password ?? PASSWORD_PRUEBAS;
  const universidadId = opciones.universidadId ?? (await universidadPorDefecto(prisma));

  const usuario = await prisma.usuario.create({
    data: {
      universidadId,
      email: opciones.email ?? `usuario-${uuidv7()}@prueba.local`,
      passwordHash: await bcrypt.hash(password, COSTO_BCRYPT_PRUEBAS),
      rol,
      estado: opciones.estado ?? 'activa',
      debeCambiarPassword: opciones.debeCambiarPassword ?? false,
      perfil: {
        create: {
          anioNacimiento: opciones.anio === undefined ? (esPersonal ? null : 2008) : opciones.anio,
        },
      },
    },
  });

  if (opciones.aceptarDocumentos ?? true) {
    const documentos = await prisma.documentoLegal.findMany({
      where: { universidadId, publicadoAt: { lte: new Date() } },
      orderBy: { version: 'desc' },
    });
    // Ordenados por versión descendente: el primero de cada tipo es el vigente.
    const vigentes = new Map<string, (typeof documentos)[number]>();
    for (const documento of documentos) {
      if (!vigentes.has(documento.tipo)) vigentes.set(documento.tipo, documento);
    }
    for (const documento of vigentes.values()) {
      await prisma.consentimiento.create({
        data: {
          universidadId,
          usuarioId: usuario.id,
          tipo: documento.tipo,
          documentoId: documento.id,
          versionDocumento: String(documento.version),
          ip: '127.0.0.1',
        },
      });
    }
  }

  return { usuario, password };
}

/**
 * Crea un usuario y le abre una sesión sin pasar por `/auth/login`: emite el access token y la
 * primera familia de refresh tokens igual que el inicio de sesión.
 */
export async function iniciarSesionComo(
  app: INestApplicationContext,
  rol: Rol,
  opciones: Omit<OpcionesUsuario, 'rol'> = {},
): Promise<SesionDePrueba> {
  const creado = await crearUsuario(app, { ...opciones, rol });
  const tokens = app.get(TokensService);
  const refresh = tokens.generarRefresh();
  const familia = await app.get(RefreshTokensRepository).crearFamilia({
    usuarioId: creado.usuario.id,
    tokenHash: refresh.hash,
    expiraAt: tokens.expiracionRefresh(),
    familiaExpiraAt: tokens.expiracionFamilia(),
    userAgent: 'supertest',
  });
  const { accessToken } = await tokens.firmarAcceso({
    usuarioId: creado.usuario.id,
    universidadId: creado.usuario.universidadId,
    rol,
    sid: familia.familiaId,
    scope: creado.usuario.estado === 'pendiente_eliminacion' ? 'cancelar_eliminacion' : 'app',
    debeCambiarPassword: creado.usuario.debeCambiarPassword,
    documentosPendientes: opciones.aceptarDocumentos === false ? 1 : 0,
  });

  return {
    ...creado,
    accessToken,
    refreshToken: refresh.token,
    cookie: `${NOMBRE_COOKIE_REFRESH}=${refresh.token}`,
    sid: familia.familiaId,
  };
}

/** Segunda universidad con una carrera y sus documentos v1, para probar el aislamiento (FR-034). */
export async function crearSegundaUniversidad(app: INestApplicationContext) {
  const prisma = app.get(PrismaService);
  const sufijo = uuidv7().slice(-8);
  return prisma.universidad.create({
    data: {
      nombre: `Universidad de Prueba ${sufijo}`,
      siglas: `UP${sufijo}`.toUpperCase(),
      slug: `prueba-${sufijo}`,
      carreras: {
        create: [
          { nombre: 'Carrera de Prueba', slug: 'carrera-de-prueba', areaAcademica: 'ciencias' },
        ],
      },
      documentosLegales: {
        create: [
          {
            tipo: 'terminos',
            version: 1,
            titulo: 'Términos',
            contenido: '# Términos',
            publicadoAt: new Date(),
          },
          {
            tipo: 'privacidad',
            version: 1,
            titulo: 'Privacidad',
            contenido: '# Privacidad',
            publicadoAt: new Date(),
          },
        ],
      },
    },
    include: { carreras: true, documentosLegales: true },
  });
}
