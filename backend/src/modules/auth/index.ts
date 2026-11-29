// API pública del módulo auth: otros módulos solo importan desde aquí (principio I).
export { AuthModule } from './auth.module';
export { AuditoriaService } from './application/auditoria.service';
export { AuthFacade } from './application/auth.facade';
export type {
  DatosNuevoPersonal,
  PaginaUsuarios,
  RolPersonal,
} from './application/gestion-usuarios.service';
export type { FiltrosListado, UsuarioListado } from './infrastructure/usuarios.repository';
// Reglas de validación compartidas, para los DTOs de otros módulos.
export { EsContrasenaSegura, EsCorreo, NormalizarCorreo } from './api/dto/validadores';
export { MENSAJES_PERFIL } from './domain/reglas-perfil';
