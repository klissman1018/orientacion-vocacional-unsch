import type { INestApplicationContext } from '@nestjs/common';
import { PATH_METADATA } from '@nestjs/common/constants';
import { DiscoveryService, MetadataScanner, Reflector } from '@nestjs/core';
import { CLAVE_PUBLICA, CLAVE_ROLES } from './decoradores';

/** Rutas que no declaran `@Public()` ni `@Roles(...)`, como `Controlador.metodo`. */
export function buscarRutasSinAcceso(app: INestApplicationContext): string[] {
  const discovery = app.get(DiscoveryService);
  const reflector = app.get(Reflector);
  const scanner = new MetadataScanner();
  const faltantes: string[] = [];

  for (const envoltorio of discovery.getControllers()) {
    const { instance, metatype } = envoltorio;
    if (!instance || !metatype) continue;
    const prototipo = Object.getPrototypeOf(instance) as object;

    for (const nombre of scanner.getAllMethodNames(prototipo)) {
      const metodo = (prototipo as Record<string, unknown>)[nombre];
      if (typeof metodo !== 'function') continue;
      // Solo los métodos con @Get, @Post, etc. son rutas.
      if (Reflect.getMetadata(PATH_METADATA, metodo) === undefined) continue;

      const destinos = [metodo, metatype];
      const esPublica = reflector.getAllAndOverride<boolean>(CLAVE_PUBLICA, destinos);
      const roles = reflector.getAllAndOverride<unknown[]>(CLAVE_ROLES, destinos);
      if (!esPublica && !roles?.length) faltantes.push(`${metatype.name}.${nombre}`);
    }
  }
  return faltantes;
}

/**
 * Denegación por defecto (research R-07): el arranque falla si alguna ruta no declara quién
 * puede usarla. Requiere `DiscoveryModule` en el módulo raíz.
 */
export function verificarRutas(app: INestApplicationContext): void {
  const faltantes = buscarRutasSinAcceso(app);
  if (faltantes.length > 0) {
    throw new Error(
      `Rutas sin @Public() ni @Roles(...): ${faltantes.join(', ')}. ` +
        'Toda ruta debe declarar quién puede usarla.',
    );
  }
}
