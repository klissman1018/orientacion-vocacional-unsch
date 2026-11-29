import type { CacheService } from '../../../shared/cache/cache.service';
import type { CatalogoFacade } from '../../catalogo';
import type { DocumentosLegalesRepository } from '../infrastructure/documentos-legales.repository';
import { claveVigentes, tituloDeMarkdown, TTL_VIGENTES_SEG } from './documentos-legales.cache';
import { DocumentosLegalesService } from './documentos-legales.service';

const PUBLICADO = new Date('2026-11-28T10:00:00Z');
const fila = (tipo: string, version: number) => ({
  id: `doc-${tipo}-${version}`,
  universidadId: 'uni-1',
  tipo,
  version,
  titulo: `Título ${tipo}`,
  contenido: `# ${tipo}`,
  publicadoAt: PUBLICADO,
  createdAt: PUBLICADO,
});

function crear() {
  const deps = {
    repositorio: {
      vigentes: jest
        .fn()
        .mockResolvedValue({ terminos: fila('terminos', 2), privacidad: fila('privacidad', 1) }),
      ultimaVersion: jest.fn().mockResolvedValue(2),
      crear: jest.fn().mockResolvedValue(undefined),
    },
    cache: {
      obtenerOCalcular: jest.fn((_c: string, _t: number, calcular: () => Promise<unknown>) =>
        calcular(),
      ),
      invalidar: jest.fn().mockResolvedValue(1),
    },
    catalogo: {
      resolverUniversidad: jest.fn().mockResolvedValue({ id: 'uni-1', slug: 'unsch', nombre: 'U' }),
    },
  };
  const servicio = new DocumentosLegalesService(
    deps.repositorio as unknown as DocumentosLegalesRepository,
    deps.cache as unknown as CacheService,
    deps.catalogo as unknown as CatalogoFacade,
  );
  return { servicio, deps };
}

describe('DocumentosLegalesService', () => {
  it('cachea los vigentes 10 minutos con la clave de la universidad y fechas ISO', async () => {
    const { servicio, deps } = crear();
    const vigentes = await servicio.vigentes('uni-1');
    expect(deps.cache.obtenerOCalcular).toHaveBeenCalledWith(
      'legal:uni-1:vigentes',
      TTL_VIGENTES_SEG,
      expect.any(Function),
    );
    expect(vigentes.terminos).toEqual({
      id: 'doc-terminos-2',
      version: 2,
      titulo: 'Título terminos',
      contenido: '# terminos',
      publicadoAt: '2026-11-28T10:00:00.000Z',
    });
  });

  it('la respuesta pública no expone ids', async () => {
    const { servicio } = crear();
    const publicos = await servicio.vigentesPublicos('unsch');
    expect(publicos.terminos).not.toHaveProperty('id');
    expect(publicos.privacidad?.version).toBe(1);
  });

  it('una universidad inexistente → no_encontrado', async () => {
    const { servicio, deps } = crear();
    deps.catalogo.resolverUniversidad.mockResolvedValue(null);
    await expect(servicio.vigentesPublicos('otra')).rejects.toMatchObject({
      codigo: 'no_encontrado',
    });
  });

  it('versiones vigentes en el formato del dominio, omitiendo los tipos sin publicar', async () => {
    const { servicio, deps } = crear();
    deps.repositorio.vigentes.mockResolvedValue({ terminos: fila('terminos', 3) });
    expect(await servicio.versionesVigentes('uni-1')).toEqual([{ tipo: 'terminos', version: 3 }]);
  });

  it('publicar crea la versión siguiente con el título del Markdown e invalida la caché', async () => {
    const { servicio, deps } = crear();
    const version = await servicio.publicar(
      'uni-1',
      'terminos',
      '> Borrador\n\n# Términos nuevos\n\nTexto',
    );
    expect(version).toBe(3);
    expect(deps.repositorio.crear).toHaveBeenCalledWith(
      expect.objectContaining({
        universidadId: 'uni-1',
        tipo: 'terminos',
        version: 3,
        titulo: 'Términos nuevos',
      }),
    );
    expect(deps.cache.invalidar).toHaveBeenCalledWith(claveVigentes('uni-1'));
  });

  it('tituloDeMarkdown usa el valor por defecto si no hay encabezado', () => {
    expect(tituloDeMarkdown('sin título', 'terminos')).toBe('terminos');
  });
});
