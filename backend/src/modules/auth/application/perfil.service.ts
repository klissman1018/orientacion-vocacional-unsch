import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { UsuarioActualDto } from '../../../shared/auth/tipos';
import { CodigoError } from '../../../shared/errores/codigos';
import { type ErrorDeCampo, ProblemaException } from '../../../shared/errores/problema.exception';
import { CatalogoFacade } from '../../catalogo';
import { type AvancePerfil, calcularAvance } from '../domain/avance-perfil';
import { MENSAJES_PERFIL } from '../domain/reglas-perfil';
import {
  type CambiosPerfil,
  type PerfilConCarrera,
  PerfilesRepository,
} from '../infrastructure/perfiles.repository';

export interface Preferencias {
  modalidad: string;
  sede: string;
  notificaciones: boolean;
}

/** `PerfilDto` de contracts/api-v1.md. */
export interface PerfilVista {
  nombres: string | null;
  apellidos: string | null;
  anioNacimiento: number | null;
  colegioProcedencia: string | null;
  carrera: { id: string; nombre: string } | null;
  ciclo: number | null;
  preferencias: Preferencias | null;
  avance: AvancePerfil;
}

export type RolConPerfil = 'postulante' | 'estudiante';

/** Campos que solo puede editar el otro rol: se responden con 422 (data-model, *Perfil*). */
const CAMPOS_DE_OTRO_ROL: Record<RolConPerfil, readonly (keyof CambiosPerfil)[]> = {
  postulante: ['carreraId', 'ciclo'],
  estudiante: ['colegioProcedencia'],
};

const MENSAJE_CAMPO_AJENO: Record<string, string> = {
  carreraId: 'La carrera se elige cuando ya estudias en la universidad.',
  ciclo: 'El ciclo se elige cuando ya estudias en la universidad.',
  colegioProcedencia: 'El colegio solo se pide a quienes están por postular.',
};

function leerPreferencias(valor: Prisma.JsonValue | undefined): Preferencias | null {
  if (valor === null || valor === undefined || typeof valor !== 'object' || Array.isArray(valor)) {
    return null;
  }
  const { modalidad, sede, notificaciones } = valor as Record<string, unknown>;
  if (typeof modalidad !== 'string' || typeof sede !== 'string') return null;
  return { modalidad, sede, notificaciones: notificaciones === true };
}

/** Perfil de postulantes y estudiantes, con guardado por partes y avance (US4, FR-023 a FR-026). */
@Injectable()
export class PerfilService {
  constructor(
    private readonly perfiles: PerfilesRepository,
    private readonly catalogo: CatalogoFacade,
  ) {}

  async obtener(usuario: UsuarioActualDto): Promise<PerfilVista> {
    const perfil = await this.perfiles.obtener(usuario.sub);
    if (!perfil) throw new ProblemaException(CodigoError.NoEncontrado);
    return this.aVista(usuario.rol as RolConPerfil, perfil);
  }

  async actualizar(usuario: UsuarioActualDto, cambios: CambiosPerfil): Promise<PerfilVista> {
    const rol = usuario.rol as RolConPerfil;
    await this.validar(rol, usuario.uid, cambios);
    const perfil = await this.perfiles.actualizarParcial(usuario.sub, cambios);
    return this.aVista(rol, perfil);
  }

  /**
   * Lo que el DTO no puede saber: los campos de otro rol y que la carrera sea activa y de la
   * universidad del usuario. Reúne todos los errores en un solo 422.
   */
  async validar(rol: RolConPerfil, universidadId: string, cambios: CambiosPerfil): Promise<void> {
    const errores: ErrorDeCampo[] = CAMPOS_DE_OTRO_ROL[rol]
      .filter((campo) => cambios[campo] !== undefined)
      .map((campo) => ({ campo, mensaje: MENSAJE_CAMPO_AJENO[campo] }));

    if (
      rol === 'estudiante' &&
      typeof cambios.carreraId === 'string' &&
      !(await this.catalogo.validarCarrera(universidadId, cambios.carreraId))
    ) {
      errores.push({ campo: 'carreraId', mensaje: MENSAJES_PERFIL.carrera });
    }
    if (errores.length > 0) {
      throw new ProblemaException(CodigoError.Validacion, {
        detail: 'Revisa los campos marcados.',
        errors: errores,
      });
    }
  }

  aVista(rol: RolConPerfil, perfil: PerfilConCarrera): PerfilVista {
    const preferencias = leerPreferencias(perfil.preferencias);
    return {
      nombres: perfil.nombres,
      apellidos: perfil.apellidos,
      anioNacimiento: perfil.anioNacimiento,
      colegioProcedencia: perfil.colegioProcedencia,
      carrera: perfil.carrera,
      ciclo: perfil.ciclo,
      preferencias,
      // Postulante y estudiante siempre tienen avance (solo es null para el personal).
      avance: calcularAvance(rol, { ...perfil, preferencias }) ?? { porcentaje: 0, faltantes: [] },
    };
  }
}
