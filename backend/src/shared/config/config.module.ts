import { Global, Module } from '@nestjs/common';
import { Configuracion, obtenerConfiguracion } from './configuracion';

/** Expone la configuración validada en toda la aplicación. Falla el arranque si es inválida. */
@Global()
@Module({
  providers: [{ provide: Configuracion, useFactory: obtenerConfiguracion }],
  exports: [Configuracion],
})
export class ConfigModule {}
