import { Injectable } from '@nestjs/common';
import bcrypt from 'bcrypt';
import { Configuracion } from '../../../shared/config/configuracion';
import { CodigoError } from '../../../shared/errores/codigos';
import { ProblemaException } from '../../../shared/errores/problema.exception';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { completarContexto, obtenerContexto } from '../../../shared/tenant/contexto-peticion';
import { ipValida } from '../../../shared/tenant/ip';
import { CatalogoFacade } from '../../catalogo';
import { consentimientosDeRegistro } from '../domain/consentimientos';
import { esCorreoValido, normalizarCorreo } from '../domain/correo';
import { anioActualLima, evaluarEdad } from '../domain/politica-edad';
import { ConsentimientosRepository } from '../infrastructure/consentimientos.repository';
import { UsuariosRepository } from '../infrastructure/usuarios.repository';
import { AuditoriaService } from './auditoria.service';
import { DocumentosLegalesService } from './documentos-legales.service';
import { type SesionAbierta, SesionService } from './sesion.service';

export const ROLES_REGISTRABLES = ['postulante', 'estudiante'] as const;
type RolRegistrable = (typeof ROLES_REGISTRABLES)[number];

export interface DatosRegistro {
  rol: string;
  email: string;
  password: string;
  anioNacimiento: number;
  consentimientos: { terminosVersion: number; privacidadVersion: number };
  declaracionTutor?: boolean;
  emailTutor?: string;
}

const esRolRegistrable = (rol: string): rol is RolRegistrable =>
  (ROLES_REGISTRABLES as readonly string[]).includes(rol);

/**
 * Registro de postulantes y estudiantes (US1). Todo lo que puede rechazarse se comprueba
 * **antes** de escribir: a un menor de 14 no se le guarda ningún dato (FR-005a).
 */
@Injectable()
export class RegistrarService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: Configuracion,
    private readonly catalogo: CatalogoFacade,
    private readonly documentos: DocumentosLegalesService,
    private readonly usuarios: UsuariosRepository,
    private readonly consentimientos: ConsentimientosRepository,
    private readonly auditoria: AuditoriaService,
    private readonly sesiones: SesionService,
  ) {}

  async registrar(datos: DatosRegistro, userAgent?: string | null): Promise<SesionAbierta> {
    if (!esRolRegistrable(datos.rol)) throw new ProblemaException(CodigoError.RolNoPermitido);

    // 1. Edad, antes de cualquier escritura.
    const evaluacion = evaluarEdad(datos.anioNacimiento, anioActualLima());
    if (evaluacion === 'menor_de_14') throw new ProblemaException(CodigoError.MenorDe14);
    if (evaluacion === 'invalido') {
      throw new ProblemaException(CodigoError.Validacion, {
        errors: [{ campo: 'anioNacimiento', mensaje: 'Revisa el año de nacimiento.' }],
      });
    }
    if (evaluacion === 'requiere_tutor' && datos.declaracionTutor !== true) {
      throw new ProblemaException(CodigoError.TutorRequerido);
    }

    // 2. Correos normalizados; el del tutor (opcional) debe ser otro.
    const email = normalizarCorreo(datos.email);
    const emailTutor =
      evaluacion === 'requiere_tutor' && datos.emailTutor
        ? normalizarCorreo(datos.emailTutor)
        : null;
    if (emailTutor !== null && (!esCorreoValido(emailTutor) || emailTutor === email)) {
      throw new ProblemaException(CodigoError.Validacion, {
        errors: [
          {
            campo: 'emailTutor',
            mensaje: 'Escribe un correo válido para tu tutor o déjalo vacío.',
          },
        ],
      });
    }

    // 3. Universidad y versiones que la persona vio: deben ser las vigentes.
    const universidad = await this.catalogo.resolverUniversidad();
    if (!universidad) throw new ProblemaException(CodigoError.ServicioNoDisponible);
    const vigentes = await this.documentos.vigentes(universidad.id);
    const { terminos, privacidad } = vigentes;
    if (
      !terminos ||
      !privacidad ||
      terminos.version !== datos.consentimientos.terminosVersion ||
      privacidad.version !== datos.consentimientos.privacidadVersion
    ) {
      throw new ProblemaException(CodigoError.VersionDesactualizada);
    }

    // 4. Correo libre (la carrera entre dos registros iguales la resuelve el UNIQUE: P2002 → 409).
    const existente = await this.usuarios.buscarPorEmail(email);
    if (existente) {
      throw new ProblemaException(
        existente.estado === 'pendiente_eliminacion'
          ? CodigoError.EliminacionEnCurso
          : CodigoError.CorreoRegistrado,
      );
    }

    // 5. Hash fuera de la transacción: bcrypt tarda ~250 ms y no debe retener la conexión.
    const passwordHash = await bcrypt.hash(datos.password, this.config.BCRYPT_COST);
    const ip = ipValida(obtenerContexto().ip);
    const nuevos = consentimientosDeRegistro(
      evaluacion,
      { terminos: terminos.version, privacidad: privacidad.version },
      emailTutor,
    );

    // 6. Usuario, perfil, consentimientos y auditoría: todo o nada.
    const usuario = await this.prisma.$transaction(async (tx) => {
      const creado = await this.usuarios.crearConPerfil(tx, {
        universidadId: universidad.id,
        email,
        passwordHash,
        rol: datos.rol as RolRegistrable,
        anioNacimiento: datos.anioNacimiento,
      });
      await this.consentimientos.insertarVarios(
        nuevos.map((c) => ({
          universidadId: universidad.id,
          usuarioId: creado.id,
          tipo: c.tipo,
          documentoId: c.tipo === 'tutor' ? null : vigentes[c.tipo]!.id,
          versionDocumento: String(c.version),
          ip,
          emailTutor: c.emailTutor,
        })),
        tx,
      );
      completarContexto({ usuarioId: creado.id, universidadId: universidad.id });
      await this.auditoria.registrar(
        'registro',
        {
          usuarioId: creado.id,
          universidadId: universidad.id,
          entidad: 'usuario',
          entidadId: creado.id,
          cambios: { rol: creado.rol, conTutor: evaluacion === 'requiere_tutor' },
        },
        tx,
      );
      return creado;
    });

    // 7. Sesión iniciada al terminar (FR-010).
    return this.sesiones.abrirSesion(usuario.id, userAgent);
  }
}
