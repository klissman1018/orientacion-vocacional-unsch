import { Module } from '@nestjs/common';
import { AnonimizarCuentaService } from '../application/anonimizar-cuenta.service';
import { AuditoriaService } from '../application/auditoria.service';
import { AuditoriaRepository } from '../infrastructure/auditoria.repository';
import { RefreshTokensRepository } from '../infrastructure/refresh-tokens.repository';

/**
 * Lo mínimo para anonimizar cuentas, sin la API: lo importa el worker (research R-10). El
 * procesador de la cola se registra aparte, solo en `WorkerModule`.
 */
@Module({
  providers: [
    AuditoriaRepository,
    AuditoriaService,
    RefreshTokensRepository,
    AnonimizarCuentaService,
  ],
  exports: [AnonimizarCuentaService],
})
export class AnonimizacionModule {}
