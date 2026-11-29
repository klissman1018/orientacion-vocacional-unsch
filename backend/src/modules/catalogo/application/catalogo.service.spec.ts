import type { CacheService } from '../../../shared/cache/cache.service';
import { validarConfiguracion } from '../../../shared/config/configuracion';
import { ProblemaException } from '../../../shared/errores/problema.exception';
import type { CatalogoRepository } from '../infrastructure/catalogo.repository';
import { CatalogoFacade } from './catalogo.facade';
import { CatalogoService, claveOpciones, TTL_OPCIONES_SEG } from './catalogo.service';

const config = validarConfiguracion({
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  REDIS_URL: 'redis://localhost:6379',
  JWT_SECRET: 's'.repeat(40),
});

const UNSCH = { id: '0192f6a0-0000-7000-8000-000000000001', slug: 'unsch', nombre: 'UNSCH' };
const CARRERA_ID = '0192f6a0-0000-7000-8000-0000000000aa';

function crear() {
  const repositorio = {
    buscarUniversidadActiva: jest.fn().mockResolvedValue(UNSCH),
    listarCarrerasActivas: jest.fn().mockResolvedValue({
      items: [{ id: CARRERA_ID, nombre: 'Biología', areaAcademica: 'ciencias' }],
      total: 29,
    }),
    existeCarreraActiva: jest.fn().mockResolvedValue(true),
  };
  // Caché transparente: siempre calcula, pero registra la clave y el TTL.
  const cache = {
    obtenerOCalcular: jest.fn((_clave: string, _ttl: number, calcular: () => Promise<unknown>) =>
      calcular(),
    ),
  };
  const servicio = new CatalogoService(
    repositorio as unknown as CatalogoRepository,
    cache as unknown as CacheService,
    config,
  );
  return { servicio, repositorio, cache };
}

describe('CatalogoService', () => {
  it('sin slug usa UNIVERSIDAD_POR_DEFECTO', async () => {
    const { servicio, repositorio } = crear();
    await servicio.resolverUniversidad();
    expect(repositorio.buscarUniversidadActiva).toHaveBeenCalledWith('unsch');
  });

  it('pagina las opciones con desplazamiento y cachea con la clave del contrato', async () => {
    const { servicio, repositorio, cache } = crear();

    const pagina = await servicio.opcionesCarreras('unsch', 3, 10);

    expect(repositorio.listarCarrerasActivas).toHaveBeenCalledWith(UNSCH.id, 20, 10);
    expect(cache.obtenerOCalcular).toHaveBeenCalledWith(
      'catalogo:unsch:opciones:p3:t10',
      TTL_OPCIONES_SEG,
      expect.any(Function),
    );
    expect(pagina).toEqual({
      items: [{ id: CARRERA_ID, nombre: 'Biología', areaAcademica: 'ciencias' }],
      pagina: 3,
      tamano: 10,
      total: 29,
    });
  });

  it('responde 404 no_encontrado si la universidad no existe', async () => {
    const { servicio, repositorio } = crear();
    repositorio.buscarUniversidadActiva.mockResolvedValue(null);
    await expect(servicio.opcionesCarreras('otra', 1, 100)).rejects.toMatchObject({
      codigo: 'no_encontrado',
    });
    await expect(servicio.opcionesCarreras('otra', 1, 100)).rejects.toBeInstanceOf(
      ProblemaException,
    );
  });

  it('valida la carrera sin consultar la BD si el id no es un UUID', async () => {
    const { servicio, repositorio } = crear();
    expect(await servicio.validarCarrera(UNSCH.id, 'no-es-uuid')).toBe(false);
    expect(repositorio.existeCarreraActiva).not.toHaveBeenCalled();
    expect(await servicio.validarCarrera(UNSCH.id, CARRERA_ID)).toBe(true);
    expect(repositorio.existeCarreraActiva).toHaveBeenCalledWith(UNSCH.id, CARRERA_ID);
  });

  it('la fachada delega en el servicio', async () => {
    const { servicio } = crear();
    const fachada = new CatalogoFacade(servicio);
    expect(await fachada.resolverUniversidad('unsch')).toEqual(UNSCH);
    expect(await fachada.validarCarrera(UNSCH.id, CARRERA_ID)).toBe(true);
  });

  it('arma la clave de caché del contrato', () => {
    expect(claveOpciones('unsch', 1, 100)).toBe('catalogo:unsch:opciones:p1:t100');
  });
});
