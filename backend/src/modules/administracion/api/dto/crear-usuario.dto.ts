import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { EsContrasenaSegura, EsCorreo, MENSAJES_PERFIL, NormalizarCorreo } from '../../../auth';

/** Letras (con tildes y ñ), espacios, apóstrofo y guion, con al menos una letra. */
const SOLO_LETRAS = /^(?=.*\p{L})[\p{L}' -]+$/u;
const recortar = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

/** `POST /admin/usuarios`: solo personal (orientador o administrador), FR-019. */
export class CrearUsuarioDto {
  @ApiProperty({ enum: ['orientador', 'administrador'] })
  @IsIn(['orientador', 'administrador'], { message: 'Elige orientador o administrador.' })
  rol!: 'orientador' | 'administrador';

  @ApiProperty({ example: 'maria.galvez@unsch.edu.pe' })
  @NormalizarCorreo()
  @EsCorreo()
  email!: string;

  @ApiProperty({ example: 'María', maxLength: 80 })
  @Transform(recortar)
  @IsString({ message: MENSAJES_PERFIL.nombres })
  @MinLength(1, { message: MENSAJES_PERFIL.nombres })
  @MaxLength(80, { message: 'Puedes usar hasta 80 caracteres.' })
  @Matches(SOLO_LETRAS, { message: MENSAJES_PERFIL.nombres })
  nombres!: string;

  @ApiProperty({ example: 'Gálvez Torres', maxLength: 80 })
  @Transform(recortar)
  @IsString({ message: MENSAJES_PERFIL.nombres })
  @MinLength(1, { message: MENSAJES_PERFIL.nombres })
  @MaxLength(80, { message: 'Puedes usar hasta 80 caracteres.' })
  @Matches(SOLO_LETRAS, { message: MENSAJES_PERFIL.nombres })
  apellidos!: string;

  @ApiProperty({ format: 'password', minLength: 8 })
  @EsContrasenaSegura()
  passwordTemporal!: string;
}
