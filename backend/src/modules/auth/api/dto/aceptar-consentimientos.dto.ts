import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional } from 'class-validator';
import { VersionesDocumentosDto } from './registro.dto';

/** `POST /consentimientos`: las versiones vigentes que la persona acepta. */
export class AceptarConsentimientosDto extends VersionesDocumentosDto {
  /** FR-012 de F05b: obligatoria (true) de 14 a 17 años si cambia la política de privacidad. */
  @ApiPropertyOptional({
    description: 'Obligatoria (true) si `usuario.requiereTutor` es true en la sesión',
  })
  @IsOptional()
  @IsBoolean({ message: 'Marca la casilla de autorización de tu tutor.' })
  declaracionTutor?: boolean;
}
