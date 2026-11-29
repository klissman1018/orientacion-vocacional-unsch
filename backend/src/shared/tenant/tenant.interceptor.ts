import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import type { PeticionAutenticada } from '../auth/tipos';
import { type ContextoPeticion, ejecutarConContexto } from './contexto-peticion';

/**
 * Fija el contexto de la petición (universidad, usuario, requestId e IP) en AsyncLocalStorage.
 * Corre después de los guards, así que el usuario ya está autenticado; en las rutas públicas la
 * universidad se resuelve más adelante (por ejemplo, desde el parámetro `universidad`).
 */
@Injectable()
export class TenantInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();

    const req = context.switchToHttp().getRequest<PeticionAutenticada>();
    const contexto: ContextoPeticion = {
      requestId: typeof req.id === 'string' ? req.id : undefined,
      ip: req.ip,
      universidadId: req.user?.uid,
      usuarioId: req.user?.sub,
    };

    return new Observable((suscriptor) =>
      ejecutarConContexto(contexto, () => next.handle().subscribe(suscriptor)),
    );
  }
}
