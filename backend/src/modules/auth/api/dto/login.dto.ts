import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { EsCorreo, MENSAJES, NormalizarCorreo } from './validadores';

/**
 * `POST /auth/login`. La contraseña no se valida contra la política (las cuentas antiguas o
 * temporales podrían no cumplirla): solo que exista y no exceda el límite de bcrypt.
 */
export class LoginDto {
  @ApiProperty({ example: 'ana@correo.com', maxLength: 254 })
  @NormalizarCorreo()
  @EsCorreo()
  email!: string;

  @ApiProperty({ example: 'clave1234', format: 'password' })
  @IsString({ message: MENSAJES.password })
  @MinLength(1, { message: MENSAJES.password })
  @MaxLength(200, { message: MENSAJES.password })
  password!: string;
}
