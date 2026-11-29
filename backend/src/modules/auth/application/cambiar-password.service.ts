import { Injectable } from '@nestjs/common';
import bcrypt from 'bcrypt';
import type { UsuarioActualDto } from '../../../shared/auth/tipos';
import { Configuracion } from '../../../shared/config/configuracion';
import { CodigoError } from '../../../shared/errores/codigos';
import { ProblemaException } from '../../../shared/errores/problema.exception';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { esContrasenaValida } from '../domain/politica-contrasena';
import { RefreshTokensRepository } from '../infrastructure/refresh-tokens.repository';
import { RevocacionStore } from '../infrastructure/revocacion.store';
import { UsuariosRepository } from '../infrastructure/usuarios.repository';
import { AuditoriaService } from './auditoria.service';

export interface DatosCambioPassword {
  actual: string;
  nueva: string;
}

/**
 * `PUT /auth/password` (FR-022, R-14). Responde 204 (contracts/api-v1.md): la sesión actual
 * sigue con su access token y su refresh token, y las **demás** sesiones del usuario se revocan
 * al instante por su `sid`. El cliente renueva la sesión (`POST /auth/refresh`) para recibir un
 * access token sin `pend.dcp`.
 */
@Injectable()
export class CambiarPasswordService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: Configuracion,
    private readonly usuarios: UsuariosRepository,
    private readonly refreshTokens: RefreshTokensRepository,
    private readonly revocacion: RevocacionStore,
    private readonly auditoria: AuditoriaService,
  ) {}

  async cambiar(actor: UsuarioActualDto, datos: DatosCambioPassword): Promise<void> {
    const usuario = await this.usuarios.buscarPorId(actor.sub);
    if (!usuario?.passwordHash || usuario.estado === 'anonimizada') {
      throw new ProblemaException(CodigoError.SesionInvalida);
    }
    if (!(await bcrypt.compare(datos.actual, usuario.passwordHash))) {
      throw new ProblemaException(CodigoError.PasswordActualIncorrecta);
    }
    if (!esContrasenaValida(datos.nueva)) {
      throw new ProblemaException(CodigoError.Validacion, {
        errors: [{ campo: 'nueva', mensaje: 'Tu contraseña aún no cumple todas las reglas.' }],
      });
    }
    if (datos.nueva === datos.actual) {
      throw new ProblemaException(CodigoError.PasswordIgualAActual);
    }

    const passwordHash = await bcrypt.hash(datos.nueva, this.config.BCRYPT_COST);
    const revocadas = await this.prisma.$transaction(async (tx) => {
      await this.usuarios.actualizarPassword(tx, usuario.id, passwordHash);
      const familias = await this.refreshTokens.revocarTodasDelUsuario(
        usuario.id,
        'cambio_password',
        actor.sid,
        tx,
      );
      await this.auditoria.registrar(
        'cambio_password',
        {
          usuarioId: usuario.id,
          universidadId: usuario.universidadId,
          cambios: { sesionesRevocadas: familias.length },
        },
        tx,
      );
      return familias;
    });
    await this.revocacion.revocarSesiones(revocadas);
  }
}
