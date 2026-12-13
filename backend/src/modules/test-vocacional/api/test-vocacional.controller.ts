import { Body, Controller, Get, Post } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import { Roles, UsuarioActual } from '../../../shared/auth/decoradores';
import type { UsuarioActualDto } from '../../../shared/auth/tipos';
import {
  type CuestionarioPublico,
  type ResultadoTestVista,
  TestVocacionalService,
} from '../application/test-vocacional.service';
import { RespuestasTestDto } from './dto/respuestas-test.dto';

/**
 * Test vocacional RIASEC (F05b). Solo postulantes y estudiantes; el resultado siempre es el del
 * usuario del token (ninguna ruta recibe un id) y nunca se guarda en caché (`no-store`).
 */
@ApiTags('test-vocacional')
@ApiBearerAuth()
@ApiForbiddenResponse({ description: 'sin_permiso (orientador y administrador)' })
@Controller('test-vocacional')
@Roles('postulante', 'estudiante')
export class TestVocacionalController {
  constructor(private readonly test: TestVocacionalService) {}

  @Get('cuestionario')
  @ApiOkResponse({ description: '{ version, escala, items: [{ id, texto }] }' })
  cuestionario(): CuestionarioPublico {
    return this.test.cuestionario();
  }

  /** Guarda el resultado y reemplaza el anterior (solo se conserva el último). */
  @Post('respuestas')
  @ApiCreatedResponse({ description: 'El resultado calculado' })
  @ApiUnprocessableEntityResponse({
    description: 'validacion · version_cuestionario_desactualizada',
  })
  responder(
    @UsuarioActual() usuario: UsuarioActualDto,
    @Body() datos: RespuestasTestDto,
  ): Promise<ResultadoTestVista> {
    return this.test.responder(usuario, datos);
  }

  @Get('resultado')
  @ApiOkResponse({ description: 'El último resultado' })
  @ApiNotFoundResponse({ description: 'sin_resultado' })
  resultado(@UsuarioActual() usuario: UsuarioActualDto): Promise<ResultadoTestVista> {
    return this.test.resultado(usuario);
  }
}
