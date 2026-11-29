import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Response } from 'express';
import type { Observable } from 'rxjs';
import {
  cabeceraCacheControl,
  CLAVE_POLITICA_CACHE,
  type PoliticaCacheValor,
} from '../auth/politica-cache.decorator';

/** Aplica `@PoliticaCache`; sin el decorador responde `Cache-Control: no-store` (principio VII). */
@Injectable()
export class CacheHeadersInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() === 'http') {
      const politica = this.reflector.getAllAndOverride<PoliticaCacheValor>(CLAVE_POLITICA_CACHE, [
        context.getHandler(),
        context.getClass(),
      ]);
      context
        .switchToHttp()
        .getResponse<Response>()
        .setHeader('Cache-Control', cabeceraCacheControl(politica));
    }
    return next.handle();
  }
}
