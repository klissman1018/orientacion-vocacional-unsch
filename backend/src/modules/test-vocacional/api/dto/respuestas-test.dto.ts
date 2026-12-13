import { ApiProperty } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { TOTAL_ITEMS, VALOR_MAXIMO, VALOR_MINIMO } from '../../domain/cuestionario-riasec-v1';

const MENSAJE_RESPUESTAS = `Responde las ${TOTAL_ITEMS} actividades con un valor del ${VALOR_MINIMO} al ${VALOR_MAXIMO}.`;

/** `POST /test-vocacional/respuestas`: todas las respuestas juntas, en el orden de los ítems. */
export class RespuestasTestDto {
  @ApiProperty({ example: 'riasec-v1' })
  @IsString({ message: 'Falta la versión del cuestionario.' })
  @MaxLength(40, { message: 'La versión del cuestionario no es válida.' })
  version!: string;

  @ApiProperty({
    type: [Number],
    minItems: TOTAL_ITEMS,
    maxItems: TOTAL_ITEMS,
    example: Array(TOTAL_ITEMS).fill(3),
    description: 'Un valor de 1 a 5 por ítem, en el orden del cuestionario',
  })
  @IsArray({ message: MENSAJE_RESPUESTAS })
  @ArrayMinSize(TOTAL_ITEMS, { message: MENSAJE_RESPUESTAS })
  @ArrayMaxSize(TOTAL_ITEMS, { message: MENSAJE_RESPUESTAS })
  @IsInt({ each: true, message: MENSAJE_RESPUESTAS })
  @Min(VALOR_MINIMO, { each: true, message: MENSAJE_RESPUESTAS })
  @Max(VALOR_MAXIMO, { each: true, message: MENSAJE_RESPUESTAS })
  respuestas!: number[];
}
