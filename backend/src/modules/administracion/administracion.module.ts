import { Module } from '@nestjs/common';
import { AuthModule } from '../auth';
import { UsuariosAdminController } from './api/usuarios-admin.controller';

/** Panel de administración (US5). Usa solo la fachada pública de auth (principio I). */
@Module({
  imports: [AuthModule],
  controllers: [UsuariosAdminController],
})
export class AdministracionModule {}
