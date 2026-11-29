import { Controller, Get, Post } from '@nestjs/common';
import { DiscoveryModule } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { Public, Roles } from './decoradores';
import { buscarRutasSinAcceso, verificarRutas } from './verificar-rutas';

@Controller('falso')
class ControladorSinMetadatos {
  @Get()
  listar(): string {
    return 'sin protección';
  }
}

@Controller('mixto')
class ControladorMixto {
  @Get('publica')
  @Public()
  publica(): string {
    return 'ok';
  }

  @Post('admin')
  @Roles('administrador')
  admin(): string {
    return 'ok';
  }

  @Get('olvidada')
  olvidada(): string {
    return 'sin protección';
  }

  /** No es una ruta: no lleva @Get ni @Post. */
  ayudante(): string {
    return 'interno';
  }
}

@Controller('clase')
@Roles('postulante', 'estudiante')
class ControladorProtegidoPorClase {
  @Get()
  ver(): string {
    return 'ok';
  }
}

async function crearContexto(...controladores: (new () => unknown)[]) {
  return Test.createTestingModule({
    imports: [DiscoveryModule],
    controllers: controladores,
  }).compile();
}

describe('verificarRutas', () => {
  it('un controlador falso sin metadatos hace fallar el arranque', async () => {
    const app = await crearContexto(ControladorSinMetadatos);
    expect(() => verificarRutas(app)).toThrow(/ControladorSinMetadatos\.listar/);
  });

  it('señala solo las rutas sin @Public ni @Roles e ignora los métodos que no son rutas', async () => {
    const app = await crearContexto(ControladorMixto);
    expect(buscarRutasSinAcceso(app)).toEqual(['ControladorMixto.olvidada']);
  });

  it('acepta @Roles a nivel de clase', async () => {
    const app = await crearContexto(ControladorProtegidoPorClase);
    expect(() => verificarRutas(app)).not.toThrow();
  });
});
