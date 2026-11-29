import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { MENSAJES } from './validadores';

/** `POST /cuenta/eliminacion`: se confirma con la contraseña (FR-030). */
export class SolicitarEliminacionDto {
  @ApiProperty({ example: 'clave1234', format: 'password' })
  @IsString({ message: MENSAJES.password })
  @MinLength(1, { message: MENSAJES.password })
  @MaxLength(200, { message: MENSAJES.password })
  password!: string;
}

/** Respuesta 202 de `POST /cuenta/eliminacion`. */
export class EliminacionSolicitadaDto {
  @ApiProperty({ format: 'date-time', example: '2026-12-06T15:00:00.000Z' })
  fechaAnonimizacion!: string;
}
