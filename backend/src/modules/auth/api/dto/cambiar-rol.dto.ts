import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { MENSAJES_PERFIL } from './actualizar-perfil.dto';

/**
 * `POST /perfil/rol`. `rol` se valida en el servicio con `puedeTransicionar`, para responder
 * `transicion_rol_no_permitida` a cualquier destino que no sea `estudiante`.
 */
export class CambiarRolDto {
  @ApiProperty({ example: 'estudiante' })
  @IsString({ message: 'Indica el rol al que quieres pasar.' })
  rol!: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsString({ message: MENSAJES_PERFIL.carrera })
  carreraId?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 12 })
  @IsOptional()
  @IsInt({ message: MENSAJES_PERFIL.ciclo })
  @Min(1, { message: MENSAJES_PERFIL.ciclo })
  @Max(12, { message: MENSAJES_PERFIL.ciclo })
  ciclo?: number;
}
