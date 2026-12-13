import { Injectable } from '@nestjs/common';
import { CodigoError } from '../../../shared/errores/codigos';
import { ProblemaException } from '../../../shared/errores/problema.exception';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import type { UsuarioActualDto } from '../../../shared/auth/tipos';
import { obtenerContexto } from '../../../shared/tenant/contexto-peticion';
import { ipValida } from '../../../shared/tenant/ip';
import { documentosPendientes, requiereDeclaracionTutor } from '../domain/consentimientos';
import { anioActualLima } from '../domain/politica-edad';
import {
  ConsentimientosRepository,
  type FilaConsentimiento,
} from '../infrastructure/consentimientos.repository';
import { UsuariosRepository } from '../infrastructure/usuarios.repository';
import { AuditoriaService } from './auditoria.service';
import { DocumentosLegalesService } from './documentos-legales.service';
import { type Sesion, SesionService } from './sesion.service';

export interface VersionesAceptadasDto {
  terminosVersion: number;
  privacidadVersion: number;
  /** Obligatoria (true) de 14 a 17 años si cambia la política de privacidad (FR-012 de F05b). */
  declaracionTutor?: boolean;
}

/** Aceptación de nuevas versiones de los documentos legales (FR-009). */
@Injectable()
export class ConsentimientosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly documentos: DocumentosLegalesService,
    private readonly consentimientos: ConsentimientosRepository,
    private readonly auditoria: AuditoriaService,
    private readonly sesiones: SesionService,
    private readonly usuarios: UsuariosRepository,
  ) {}

  /**
   * Inserta solo los documentos pendientes y devuelve la sesión con un access token nuevo, ya sin
   * `pend.docs`, para que la persona siga sin volver a ingresar.
   */
  async aceptar(usuario: UsuarioActualDto, versiones: VersionesAceptadasDto): Promise<Sesion> {
    const vigentes = await this.documentos.vigentes(usuario.uid);
    const { terminos, privacidad } = vigentes;
    if (
      !terminos ||
      !privacidad ||
      terminos.version !== versiones.terminosVersion ||
      privacidad.version !== versiones.privacidadVersion
    ) {
      throw new ProblemaException(CodigoError.VersionDesactualizada);
    }

    const aceptadas = await this.consentimientos.ultimasAceptadas(usuario.sub);
    const pendientes = documentosPendientes(
      [
        { tipo: 'terminos', version: terminos.version },
        { tipo: 'privacidad', version: privacidad.version },
      ],
      aceptadas,
    );

    if (pendientes.length > 0) {
      // De 14 a 17 años, una política nueva vuelve a pedir la declaración del tutor (FR-012).
      const cuenta = await this.usuarios.buscarPorId(usuario.sub);
      const conTutor = requiereDeclaracionTutor(
        pendientes,
        cuenta?.perfil?.anioNacimiento,
        anioActualLima(),
      );
      if (conTutor && versiones.declaracionTutor !== true) {
        throw new ProblemaException(CodigoError.TutorRequerido);
      }

      const ip = ipValida(obtenerContexto().ip);
      const filas: FilaConsentimiento[] = pendientes.map(({ tipo, version }) => ({
        universidadId: usuario.uid,
        usuarioId: usuario.sub,
        tipo,
        documentoId: vigentes[tipo]!.id,
        versionDocumento: String(version),
        ip,
        emailTutor: null,
      }));
      if (conTutor) {
        // Como en el registro: sin documento propio, con la versión de la política aceptada.
        filas.push({
          universidadId: usuario.uid,
          usuarioId: usuario.sub,
          tipo: 'tutor',
          documentoId: null,
          versionDocumento: String(privacidad.version),
          ip,
          emailTutor: null,
        });
      }
      await this.prisma.$transaction(async (tx) => {
        await this.consentimientos.insertarVarios(filas, tx);
        await this.auditoria.registrar(
          'consentimiento_aceptado',
          {
            usuarioId: usuario.sub,
            universidadId: usuario.uid,
            cambios: {
              documentos: pendientes.map(({ tipo, version }) => ({ tipo, version })),
              ...(conTutor && { declaracionTutor: true }),
            },
          },
          tx,
        );
      });
    }

    return this.sesiones.emitir(usuario.sub, usuario.sid, usuario.scope);
  }
}
