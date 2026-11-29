import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { Configuracion } from '../config/configuracion';

/** Firma y verificación de access tokens (HS256) para los guards y el módulo auth. */
@Global()
@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [Configuracion],
      useFactory: (config: Configuracion) => ({
        secret: config.JWT_SECRET,
        signOptions: { algorithm: 'HS256', expiresIn: config.JWT_ACCESS_TTL },
        verifyOptions: { algorithms: ['HS256'] },
      }),
    }),
  ],
  exports: [JwtModule],
})
export class AutenticacionModule {}
