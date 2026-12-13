import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { DiscoveryModule } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ThrottlerStorageRedisService } from '@nest-lab/throttler-storage-redis';
import { AdministracionModule } from './modules/administracion';
import { AuthModule } from './modules/auth';
import { CatalogoModule } from './modules/catalogo';
import { TestVocacionalModule } from './modules/test-vocacional';
import { AutenticacionModule } from './shared/auth/autenticacion.module';
import { EstadoCuentaGuard } from './shared/auth/estado-cuenta.guard';
import { JwtAuthGuard } from './shared/auth/jwt-auth.guard';
import { RolesGuard } from './shared/auth/roles.guard';
import { CacheHeadersInterceptor } from './shared/cache/cache-headers.interceptor';
import { CacheModule } from './shared/cache/cache.module';
import { ColasModule } from './shared/colas/colas.module';
import { ConfigModule } from './shared/config/config.module';
import { Configuracion } from './shared/config/configuracion';
import { GlobalExceptionFilter } from './shared/errores/global-exception.filter';
import { crearLimitadores } from './shared/limites/limites';
import { LoggerModule } from './shared/logger/logger.module';
import { MetricasModule } from './shared/metricas/metricas.module';
import { PrismaModule } from './shared/prisma/prisma.module';
import { RedisModule } from './shared/redis/redis.module';
import { RedisService } from './shared/redis/redis.service';
import { SaludModule } from './shared/salud/salud.module';
import { TenantInterceptor } from './shared/tenant/tenant.interceptor';

/** Módulo raíz de la API. */
@Module({
  imports: [
    ConfigModule,
    LoggerModule,
    DiscoveryModule,
    PrismaModule,
    RedisModule,
    CacheModule,
    AutenticacionModule,
    ColasModule,
    // Rate limiting compartido entre réplicas (research R-06).
    ThrottlerModule.forRootAsync({
      inject: [RedisService, Configuracion],
      useFactory: (redis: RedisService, config: Configuracion) => ({
        throttlers: crearLimitadores(config),
        storage: new ThrottlerStorageRedisService(redis.cliente),
      }),
    }),
    SaludModule,
    MetricasModule,
    AuthModule,
    CatalogoModule,
    AdministracionModule,
    TestVocacionalModule,
  ],
  providers: [
    // Guards globales, en este orden: Throttler → JwtAuth → EstadoCuenta → Roles (research R-07).
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: EstadoCuentaGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_INTERCEPTOR, useClass: TenantInterceptor },
    { provide: APP_INTERCEPTOR, useClass: CacheHeadersInterceptor },
    { provide: APP_FILTER, useClass: GlobalExceptionFilter },
  ],
})
export class AppModule {}
