import { ApiProperty } from '@nestjs/swagger';

class UniversidadSesionDto {
  @ApiProperty() id!: string;
  @ApiProperty({ example: 'unsch' }) slug!: string;
  @ApiProperty() nombre!: string;
}

class DocumentoPendienteDto {
  @ApiProperty({ enum: ['terminos', 'privacidad'] }) tipo!: string;
  @ApiProperty({ example: 2 }) version!: number;
  @ApiProperty({
    type: Number,
    nullable: true,
    example: 1,
    description: 'Última versión aceptada; null si nunca aceptó ninguna',
  })
  versionAceptada!: number | null;
}

class AvancePerfilDto {
  @ApiProperty({ example: 25 }) porcentaje!: number;
  @ApiProperty({ type: [String], example: ['apellidos', 'colegioProcedencia'] })
  faltantes!: string[];
}

class EliminacionDto {
  @ApiProperty({ format: 'date-time' }) fechaAnonimizacion!: string;
}

/** `UsuarioSesionDto` de contracts/api-v1.md (solo para la documentación OpenAPI). */
export class UsuarioSesionDto {
  @ApiProperty() id!: string;
  @ApiProperty() email!: string;
  @ApiProperty({ enum: ['postulante', 'estudiante', 'orientador', 'administrador'] }) rol!: string;
  @ApiProperty({ type: UniversidadSesionDto }) universidad!: UniversidadSesionDto;
  @ApiProperty({ type: String, nullable: true }) nombres!: string | null;
  @ApiProperty() debeCambiarPassword!: boolean;
  @ApiProperty({ type: [DocumentoPendienteDto] }) documentosPendientes!: DocumentoPendienteDto[];
  @ApiProperty({
    description:
      'De 14 a 17 años con la política de privacidad pendiente: al aceptar debe enviar declaracionTutor',
  })
  requiereTutor!: boolean;
  @ApiProperty({
    type: AvancePerfilDto,
    nullable: true,
    description: 'null para orientador y administrador',
  })
  perfil!: AvancePerfilDto | null;
  @ApiProperty({ type: EliminacionDto, nullable: true }) eliminacion!: EliminacionDto | null;
}
