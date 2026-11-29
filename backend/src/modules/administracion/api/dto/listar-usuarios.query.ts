import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

export const ROLES = ['postulante', 'estudiante', 'orientador', 'administrador'] as const;
/** Las anonimizadas no se listan nunca. */
export const ESTADOS_LISTABLES = ['activa', 'suspendida', 'pendiente_eliminacion'] as const;

const MENSAJE_Q = 'Escribe al menos 2 letras para buscar.';

/** `GET /admin/usuarios` (contracts/api-v1.md). */
export class ListarUsuariosQuery {
  @ApiPropertyOptional({ description: 'Correo o nombre (2 caracteres o más)' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: MENSAJE_Q })
  @MinLength(2, { message: MENSAJE_Q })
  @MaxLength(100, { message: 'Puedes buscar con hasta 100 caracteres.' })
  q?: string;

  @ApiPropertyOptional({ enum: ROLES })
  @IsOptional()
  @IsIn(ROLES, { message: 'Elige un rol de la lista.' })
  rol?: (typeof ROLES)[number];

  @ApiPropertyOptional({ enum: ESTADOS_LISTABLES })
  @IsOptional()
  @IsIn(ESTADOS_LISTABLES, { message: 'Elige un estado de la lista.' })
  estado?: (typeof ESTADOS_LISTABLES)[number];

  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'La página debe ser un número entero.' })
  @Min(1, { message: 'La página empieza en 1.' })
  pagina = 1;

  @ApiPropertyOptional({ minimum: 1, maximum: 50, default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'El tamaño debe ser un número entero.' })
  @Min(1, { message: 'El tamaño va de 1 a 50.' })
  @Max(50, { message: 'El tamaño va de 1 a 50.' })
  tamano = 20;
}
