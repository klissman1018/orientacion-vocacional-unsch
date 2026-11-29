import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDefined,
  IsIn,
  IsInt,
  IsOptional,
  Min,
  ValidateNested,
} from 'class-validator';
import { CodigoError } from '../../../../shared/errores/codigos';
import { rolesRegistrables } from '../../domain/politica-roles';
import {
  EsContrasenaSegura,
  EsCorreo,
  MENSAJES,
  NormalizarCorreo,
  VacioComoAusente,
} from './validadores';

export class VersionesDocumentosDto {
  @ApiProperty({ example: 1, minimum: 1 })
  @IsInt({ message: MENSAJES.consentimientos })
  @Min(1, { message: MENSAJES.consentimientos })
  terminosVersion!: number;

  @ApiProperty({ example: 1, minimum: 1 })
  @IsInt({ message: MENSAJES.consentimientos })
  @Min(1, { message: MENSAJES.consentimientos })
  privacidadVersion!: number;
}

/**
 * `POST /auth/registro`. No pide DNI, dirección ni teléfono (FR-007): `whitelist` y
 * `forbidNonWhitelisted` rechazan cualquier campo de más.
 */
export class RegistroDto {
  /** Solo `postulante` o `estudiante`; otro valor responde 422 `rol_no_permitido`. */
  @ApiProperty({ enum: rolesRegistrables, example: 'postulante' })
  @IsIn(rolesRegistrables, {
    message: MENSAJES.rol,
    context: { codigo: CodigoError.RolNoPermitido },
  })
  rol!: string;

  @ApiProperty({ example: 'ana@correo.com', maxLength: 254 })
  @NormalizarCorreo()
  @EsCorreo()
  email!: string;

  @ApiProperty({ example: 'clave1234', minLength: 8, format: 'password' })
  @EsContrasenaSegura()
  password!: string;

  /** Solo el año (minimización de datos). La edad se evalúa en el servidor. */
  @ApiProperty({ example: 2010 })
  @IsInt({ message: MENSAJES.anio })
  anioNacimiento!: number;

  @ApiProperty({
    type: VersionesDocumentosDto,
    description: 'Versiones que la persona leyó y aceptó',
  })
  @IsDefined({ message: MENSAJES.consentimientos })
  @ValidateNested()
  @Type(() => VersionesDocumentosDto)
  consentimientos!: VersionesDocumentosDto;

  @ApiPropertyOptional({ description: 'Obligatoria (true) si la edad está entre 14 y 17' })
  @IsOptional()
  @IsBoolean({ message: 'Marca la casilla de autorización de tu tutor.' })
  declaracionTutor?: boolean;

  @ApiPropertyOptional({ example: 'mama@correo.com' })
  @VacioComoAusente()
  @IsOptional()
  @NormalizarCorreo()
  @EsCorreo({ message: MENSAJES.emailTutor })
  emailTutor?: string;
}
