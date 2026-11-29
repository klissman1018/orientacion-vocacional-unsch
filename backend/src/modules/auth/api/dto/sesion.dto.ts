import { ApiProperty } from '@nestjs/swagger';
import { UsuarioSesionDto } from './usuario-sesion.dto';

/** `SesionDto` de contracts/api-v1.md. El refresh token viaja solo en la cookie `rt`. */
export class SesionDto {
  @ApiProperty({ description: 'JWT de 15 minutos; se guarda solo en memoria' })
  accessToken!: string;

  @ApiProperty({ example: 900, description: 'Segundos de vigencia del access token' })
  expiraEn!: number;

  @ApiProperty({ type: UsuarioSesionDto })
  usuario!: UsuarioSesionDto;
}
