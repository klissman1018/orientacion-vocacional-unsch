import { Injectable } from '@nestjs/common';
import { AuditoriaService } from '../../auth';
import { CatalogoFacade } from '../../catalogo';
import type { UsuarioActualDto } from '../../../shared/auth/tipos';
import { CodigoError } from '../../../shared/errores/codigos';
import { ProblemaException } from '../../../shared/errores/problema.exception';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import {
  type CarreraSugerida,
  calcularPuntajes,
  codigoRiasec,
  interpretar,
  type Puntajes,
  respuestasValidas,
} from '../domain/calculo-riasec';
import { CUESTIONARIO_VIGENTE, type Dimension } from '../domain/cuestionario-riasec-v1';
import {
  type ResultadoGuardado,
  ResultadosTestRepository,
} from '../infrastructure/resultados-test.repository';

/** El cuestionario sin la dimensión de cada ítem: no hace falta para responder. */
export interface CuestionarioPublico {
  version: string;
  escala: { valor: number; texto: string }[];
  items: { id: number; texto: string }[];
}

export interface ResultadoTestVista {
  version: string;
  codigo: string;
  empates: Dimension[];
  pocoDiferenciado: boolean;
  puntajes: Puntajes;
  carreras: CarreraSugerida[];
  completadoEn: string;
}

export interface RespuestasTest {
  version: string;
  respuestas: number[];
}

/** Test vocacional RIASEC (F05b): cuestionario, envío de respuestas y último resultado. */
@Injectable()
export class TestVocacionalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly resultados: ResultadosTestRepository,
    private readonly catalogo: CatalogoFacade,
    private readonly auditoria: AuditoriaService,
  ) {}

  cuestionario(): CuestionarioPublico {
    return {
      version: CUESTIONARIO_VIGENTE.version,
      escala: CUESTIONARIO_VIGENTE.escala.map(({ valor, texto }) => ({ valor, texto })),
      items: CUESTIONARIO_VIGENTE.items.map(({ id, texto }) => ({ id, texto })),
    };
  }

  /**
   * Calcula el resultado, reemplaza el anterior y audita `test_completado` sin puntajes ni
   * código (FR-014), todo en una transacción.
   */
  async responder(usuario: UsuarioActualDto, datos: RespuestasTest): Promise<ResultadoTestVista> {
    if (datos.version !== CUESTIONARIO_VIGENTE.version) {
      throw new ProblemaException(CodigoError.VersionCuestionarioDesactualizada);
    }
    if (!respuestasValidas(CUESTIONARIO_VIGENTE, datos.respuestas)) {
      // El DTO ya lo valida; esto protege el dominio si alguien lo llama de otra forma.
      throw new ProblemaException(CodigoError.Validacion);
    }
    const puntajes = calcularPuntajes(CUESTIONARIO_VIGENTE, datos.respuestas);
    const guardado: ResultadoGuardado = {
      versionCuestionario: CUESTIONARIO_VIGENTE.version,
      puntajes,
      codigo: codigoRiasec(puntajes).codigo,
      completadoAt: new Date(),
    };

    await this.prisma.$transaction(async (tx) => {
      await this.resultados.reemplazar(
        {
          ...guardado,
          usuarioId: usuario.sub,
          universidadId: usuario.uid,
          respuestas: [...datos.respuestas],
        },
        tx,
      );
      await this.auditoria.registrar(
        'test_completado',
        {
          usuarioId: usuario.sub,
          universidadId: usuario.uid,
          entidad: 'resultado_test',
          cambios: { version: guardado.versionCuestionario },
        },
        tx,
      );
    });

    return this.vista(guardado, usuario.uid);
  }

  async resultado(usuario: UsuarioActualDto): Promise<ResultadoTestVista> {
    const guardado = await this.resultados.buscar(usuario.sub, usuario.uid);
    if (!guardado) throw new ProblemaException(CodigoError.SinResultado);
    return this.vista(guardado, usuario.uid);
  }

  /** Las carreras se calculan al leer: si se corrige el mapeo, el resultado lo refleja. */
  private async vista(
    guardado: ResultadoGuardado,
    universidadId: string,
  ): Promise<ResultadoTestVista> {
    const perfiles = await this.catalogo.perfilesRiasec(universidadId);
    const { codigo: _recalculado, ...interpretacion } = interpretar(guardado.puntajes, perfiles);
    return {
      version: guardado.versionCuestionario,
      codigo: guardado.codigo,
      empates: interpretacion.empates,
      pocoDiferenciado: interpretacion.pocoDiferenciado,
      puntajes: guardado.puntajes,
      carreras: interpretacion.carreras,
      completadoEn: guardado.completadoAt.toISOString(),
    };
  }
}
