import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDefined,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { MENSAJES_PERFIL, MODALIDADES, SEDES } from '../../domain/reglas-perfil';

export { MENSAJES_PERFIL, MODALIDADES, SEDES };

/** Letras (con tildes y ñ), espacios, `'` y `-`, con al menos una letra. */
const SOLO_LETRAS = /^(?=.*\p{L})[\p{L}' -]+$/u;

const recortar = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class PreferenciasDto {
  @ApiPropertyOptional({ enum: MODALIDADES })
  @IsIn(MODALIDADES, { message: MENSAJES_PERFIL.preferencias })
  modalidad!: (typeof MODALIDADES)[number];

  @ApiPropertyOptional({ enum: SEDES })
  @IsIn(SEDES, { message: MENSAJES_PERFIL.preferencias })
  sede!: (typeof SEDES)[number];

  @ApiPropertyOptional()
  @IsDefined({ message: MENSAJES_PERFIL.preferencias })
  @IsBoolean({ message: MENSAJES_PERFIL.preferencias })
  notificaciones!: boolean;
}

/**
 * `PATCH /perfil`: cualquier subconjunto de campos; `null` borra un campo. `anioNacimiento` no es
 * editable (`forbidNonWhitelisted` lo rechaza). Los campos de otro rol los rechaza el servicio.
 */
export class ActualizarPerfilDto {
  @ApiPropertyOptional({ example: 'Ana', nullable: true, maxLength: 80 })
  @IsOptional()
  @Transform(recortar)
  @IsString({ message: MENSAJES_PERFIL.nombres })
  @MinLength(1, { message: MENSAJES_PERFIL.nombres })
  @MaxLength(80, { message: 'Puedes usar hasta 80 caracteres.' })
  @Matches(SOLO_LETRAS, { message: MENSAJES_PERFIL.nombres })
  nombres?: string | null;

  @ApiPropertyOptional({ example: 'Quispe Huamán', nullable: true, maxLength: 80 })
  @IsOptional()
  @Transform(recortar)
  @IsString({ message: MENSAJES_PERFIL.nombres })
  @MinLength(1, { message: MENSAJES_PERFIL.nombres })
  @MaxLength(80, { message: 'Puedes usar hasta 80 caracteres.' })
  @Matches(SOLO_LETRAS, { message: MENSAJES_PERFIL.nombres })
  apellidos?: string | null;

  @ApiPropertyOptional({
    example: 'IE Mariscal Cáceres',
    nullable: true,
    description: 'Solo postulante',
  })
  @IsOptional()
  @Transform(recortar)
  @IsString({ message: MENSAJES_PERFIL.colegio })
  @MinLength(2, { message: MENSAJES_PERFIL.colegio })
  @MaxLength(120, { message: 'Puedes usar hasta 120 caracteres.' })
  colegioProcedencia?: string | null;

  @ApiPropertyOptional({ format: 'uuid', nullable: true, description: 'Solo estudiante' })
  @IsOptional()
  @IsString({ message: MENSAJES_PERFIL.carrera })
  carreraId?: string | null;

  @ApiPropertyOptional({ minimum: 1, maximum: 12, nullable: true, description: 'Solo estudiante' })
  @IsOptional()
  @IsInt({ message: MENSAJES_PERFIL.ciclo })
  @Min(1, { message: MENSAJES_PERFIL.ciclo })
  @Max(12, { message: MENSAJES_PERFIL.ciclo })
  ciclo?: number | null;

  @ApiPropertyOptional({ type: PreferenciasDto, nullable: true, description: 'Objeto completo' })
  @IsOptional()
  @ValidateNested()
  @Type(() => PreferenciasDto)
  preferencias?: PreferenciasDto | null;
}
