import { Module } from '@nestjs/common';
import { RevocacionConsulta } from '../../shared/auth/revocacion-consulta';
import { AuditoriaService } from './application/auditoria.service';
import { TokensService } from './application/tokens.service';
import { AuditoriaRepository } from './infrastructure/auditoria.repository';
import { RefreshTokensRepository } from './infrastructure/refresh-tokens.repository';
import { RevocacionStore } from './infrastructure/revocacion.store';

/**
 * Módulo de identidad. En esta fase solo trae la base de la sesión y la auditoría; los casos de
 * uso y los controladores llegan con las historias US1–US6.
 */
@Module({
  providers: [
    TokensService,
    RefreshTokensRepository,
    RevocacionStore,
    { provide: RevocacionConsulta, useExisting: RevocacionStore },
    AuditoriaRepository,
    AuditoriaService,
  ],
  exports: [
    RevocacionConsulta,
    AuditoriaService,
    TokensService,
    RefreshTokensRepository,
    RevocacionStore,
  ],
})
export class AuthModule {}
