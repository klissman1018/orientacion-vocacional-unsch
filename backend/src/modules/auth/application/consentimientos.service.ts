import { Injectable } from '@nestjs/common';
import { CodigoError } from '../../../shared/errores/codigos';
import { ProblemaException } from '../../../shared/errores/problema.exception';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import type { UsuarioActualDto } from '../../../shared/auth/tipos';
import { obtenerContexto } from '../../../shared/tenant/contexto-peticion';
import { ipValida } from '../../../shared/tenant/ip';
import { documentosPendientes } from '../domain/consentimientos';
import { ConsentimientosRepository } from '../infrastructure/consentimientos.repository';
import { AuditoriaService } from './auditoria.service';
import { DocumentosLegalesService } from './documentos-legales.service';
import { type Sesion, SesionService } from './sesion.service';

export interface VersionesAceptadasDto {
  terminosVersion: number;
  privacidadVersion: number;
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
      const ip = ipValida(obtenerContexto().ip);
      await this.prisma.$transaction(async (tx) => {
        await this.consentimientos.insertarVarios(
          pendientes.map(({ tipo, version }) => ({
            universidadId: usuario.uid,
            usuarioId: usuario.sub,
            tipo,
            documentoId: vigentes[tipo]!.id,
            versionDocumento: String(version),
            ip,
            emailTutor: null,
          })),
          tx,
        );
        await this.auditoria.registrar(
          'consentimiento_aceptado',
          {
            usuarioId: usuario.sub,
            universidadId: usuario.uid,
            cambios: { documentos: pendientes.map(({ tipo, version }) => ({ tipo, version })) },
          },
          tx,
        );
      });
    }

    return this.sesiones.emitir(usuario.sub, usuario.sid, usuario.scope);
  }
}
