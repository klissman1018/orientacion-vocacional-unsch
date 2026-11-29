import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { EsContrasenaSegura, MENSAJES } from './validadores';

/** `PUT /auth/password`. */
export class CambiarPasswordDto {
  @ApiProperty({ example: 'clave1234', format: 'password' })
  @IsString({ message: MENSAJES.password })
  @MinLength(1, { message: MENSAJES.password })
  @MaxLength(200, { message: MENSAJES.password })
  actual!: string;

  @ApiProperty({ example: 'nuevaClave2026', minLength: 8, format: 'password' })
  @EsContrasenaSegura()
  nueva!: string;
}
