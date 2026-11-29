import { ApiProperty } from '@nestjs/swagger';
import { EsContrasenaSegura } from '../../../auth';

/** `POST /admin/usuarios/{id}/password-temporal`. */
export class PasswordTemporalDto {
  @ApiProperty({ format: 'password', minLength: 8 })
  @EsContrasenaSegura()
  passwordTemporal!: string;
}
