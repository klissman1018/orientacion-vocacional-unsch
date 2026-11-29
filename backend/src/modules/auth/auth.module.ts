import { Module } from '@nestjs/common';
import { RevocacionConsulta } from '../../shared/auth/revocacion-consulta';
import { ColasModule } from '../../shared/colas/colas.module';
import { CatalogoModule } from '../catalogo';
import { AuthController } from './api/auth.controller';
import { CuentaController } from './api/cuenta.controller';
import { LegalController } from './api/legal.controller';
import { PerfilController } from './api/perfil.controller';
import { AuditoriaService } from './application/auditoria.service';
import { AuthFacade } from './application/auth.facade';
import { CambiarPasswordService } from './application/cambiar-password.service';
import { CambiarRolService } from './application/cambiar-rol.service';
import { CancelarEliminacionService } from './application/cancelar-eliminacion.service';
import { CerrarSesionService } from './application/cerrar-sesion.service';
import { ConsentimientosService } from './application/consentimientos.service';
import { DocumentosLegalesService } from './application/documentos-legales.service';
import { GestionUsuariosService } from './application/gestion-usuarios.service';
import { IniciarSesionService } from './application/iniciar-sesion.service';
import { PerfilService } from './application/perfil.service';
import { RegistrarService } from './application/registrar.service';
import { RenovarSesionService } from './application/renovar-sesion.service';
import { SesionService } from './application/sesion.service';
import { SolicitarEliminacionService } from './application/solicitar-eliminacion.service';
import { TokensService } from './application/tokens.service';
import { AuditoriaRepository } from './infrastructure/auditoria.repository';
import { ConsentimientosRepository } from './infrastructure/consentimientos.repository';
import { DocumentosLegalesRepository } from './infrastructure/documentos-legales.repository';
import { IntentosStore } from './infrastructure/intentos.store';
import { PerfilesRepository } from './infrastructure/perfiles.repository';
import { RefreshTokensRepository } from './infrastructure/refresh-tokens.repository';
import { RevocacionStore } from './infrastructure/revocacion.store';
import { UsuariosRepository } from './infrastructure/usuarios.repository';
import { ProgramadorAnonimizacion } from './jobs/programador';

/** Módulo de identidad: registro, inicio y cierre de sesión, consentimientos y auditoría. */
@Module({
  // ColasModule: la eliminación encola la anonimización y la API registra el programador diario.
  imports: [CatalogoModule, ColasModule],
  controllers: [AuthController, LegalController, PerfilController, CuentaController],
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
    IntentosStore,
    IniciarSesionService,
    RenovarSesionService,
    CerrarSesionService,
    CambiarPasswordService,
    PerfilesRepository,
    PerfilService,
    CambiarRolService,
    GestionUsuariosService,
    SolicitarEliminacionService,
    CancelarEliminacionService,
    ProgramadorAnonimizacion,
    AuthFacade,
  ],
  exports: [
    AuthFacade,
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
