import { ApiProperty } from '@nestjs/swagger';
import { MODALIDADES, SEDES } from './actualizar-perfil.dto';

class CarreraPerfilDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Ingeniería de Sistemas' })
  nombre!: string;
}

class PreferenciasPerfilDto {
  @ApiProperty({ enum: MODALIDADES })
  modalidad!: string;

  @ApiProperty({ enum: SEDES })
  sede!: string;

  @ApiProperty()
  notificaciones!: boolean;
}

class AvanceDto {
  @ApiProperty({ example: 25 })
  porcentaje!: number;

  @ApiProperty({ type: [String], example: ['apellidos', 'colegioProcedencia'] })
  faltantes!: string[];
}

/** Respuesta de `GET /perfil` y `PATCH /perfil` (contracts/api-v1.md). */
export class PerfilDto {
  @ApiProperty({ nullable: true, type: String })
  nombres!: string | null;

  @ApiProperty({ nullable: true, type: String })
  apellidos!: string | null;

  @ApiProperty({ nullable: true, type: Number, example: 2010 })
  anioNacimiento!: number | null;

  @ApiProperty({ nullable: true, type: String })
  colegioProcedencia!: string | null;

  @ApiProperty({ nullable: true, type: CarreraPerfilDto })
  carrera!: CarreraPerfilDto | null;

  @ApiProperty({ nullable: true, type: Number })
  ciclo!: number | null;

  @ApiProperty({ nullable: true, type: PreferenciasPerfilDto })
  preferencias!: PreferenciasPerfilDto | null;

  @ApiProperty({ type: AvanceDto })
  avance!: AvanceDto;
}
