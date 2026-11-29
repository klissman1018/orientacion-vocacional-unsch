import { Module } from '@nestjs/common';
import { RevocacionConsulta } from '../../shared/auth/revocacion-consulta';
import { CatalogoModule } from '../catalogo';
import { AuthController } from './api/auth.controller';
import { LegalController } from './api/legal.controller';
import { AuditoriaService } from './application/auditoria.service';
import { ConsentimientosService } from './application/consentimientos.service';
import { DocumentosLegalesService } from './application/documentos-legales.service';
import { RegistrarService } from './application/registrar.service';
import { SesionService } from './application/sesion.service';
import { TokensService } from './application/tokens.service';
import { AuditoriaRepository } from './infrastructure/auditoria.repository';
import { ConsentimientosRepository } from './infrastructure/consentimientos.repository';
import { DocumentosLegalesRepository } from './infrastructure/documentos-legales.repository';
import { RefreshTokensRepository } from './infrastructure/refresh-tokens.repository';
import { RevocacionStore } from './infrastructure/revocacion.store';
import { UsuariosRepository } from './infrastructure/usuarios.repository';

/** Módulo de identidad: registro, sesión, consentimientos y auditoría. */
@Module({
  imports: [CatalogoModule],
  controllers: [AuthController, LegalController],
  providers: [
    TokensService,
    RefreshTokensRepository,
    RevocacionStore,
    { provide: RevocacionConsulta, useExisting: RevocacionStore },
    AuditoriaRepository,
    AuditoriaService,
    UsuariosRepository,
    ConsentimientosRepository,
    DocumentosLegalesRepository,
    DocumentosLegalesService,
    SesionService,
    RegistrarService,
    ConsentimientosService,
  ],
  exports: [
    RevocacionConsulta,
    AuditoriaService,
    TokensService,
    RefreshTokensRepository,
    RevocacionStore,
    SesionService,
    DocumentosLegalesService,
  ],
})
export class AuthModule {}
