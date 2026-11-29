import request from 'supertest';
import { CARRERAS_UNSCH } from '../prisma/seed-data/carreras-unsch';
import { type AppDePrueba, crearApp } from './utils/crear-app';
import { crearSegundaUniversidad } from './utils/fabricas';
import { limpiar } from './utils/limpiar';

const RUTA = '/api/v1/carreras/opciones';

interface Opcion {
  id: string;
  nombre: string;
  areaAcademica: string;
}

describe('GET /carreras/opciones (integración)', () => {
  let prueba: AppDePrueba;

  beforeAll(async () => {
    prueba = await crearApp();
  });

  beforeEach(async () => {
    await limpiar(prueba.prisma, prueba.redis);
  });

  afterAll(async () => {
    await prueba.cerrar();
  });

  it('por defecto devuelve la primera página de 100 con el total de carreras activas', async () => {
    const res = await request(prueba.servidor).get(RUTA).expect(200);

    expect(res.body).toMatchObject({ pagina: 1, tamano: 100, total: CARRERAS_UNSCH.length });
    expect(res.body.items).toHaveLength(CARRERAS_UNSCH.length);
    expect(Object.keys(res.body.items[0] as object).sort()).toEqual([
      'areaAcademica',
      'id',
      'nombre',
    ]);
  });

  it('ordena por nombre', async () => {
    const res = await request(prueba.servidor).get(RUTA).expect(200);
    const nombres = (res.body.items as Opcion[]).map((c) => c.nombre);
    expect(nombres).toEqual([...nombres].sort((a, b) => a.localeCompare(b, 'es')));
  });

  it('pagina sin repetir ni saltar carreras', async () => {
    const p1 = await request(prueba.servidor)
      .get(RUTA)
      .query({ pagina: 1, tamano: 10 })
      .expect(200);
    const p2 = await request(prueba.servidor)
      .get(RUTA)
      .query({ pagina: 2, tamano: 10 })
      .expect(200);
    const todas = await request(prueba.servidor).get(RUTA).expect(200);

    expect(p1.body).toMatchObject({ pagina: 1, tamano: 10, total: CARRERAS_UNSCH.length });
    expect(p2.body).toMatchObject({ pagina: 2, tamano: 10, total: CARRERAS_UNSCH.length });
    const ids = (r: request.Response) => (r.body.items as Opcion[]).map((c) => c.id);
    expect([...ids(p1), ...ids(p2)]).toEqual(ids(todas).slice(0, 20));
  });

  it('una página fuera de rango devuelve items vacío con el total', async () => {
    const res = await request(prueba.servidor)
      .get(RUTA)
      .query({ pagina: 50, tamano: 10 })
      .expect(200);
    expect(res.body).toEqual({ items: [], pagina: 50, tamano: 10, total: CARRERAS_UNSCH.length });
  });

  it('excluye las carreras inactivas', async () => {
    const unsch = await prueba.prisma.universidad.findUniqueOrThrow({ where: { slug: 'unsch' } });
    await prueba.prisma.carrera.update({
      where: { universidadId_slug: { universidadId: unsch.id, slug: CARRERAS_UNSCH[0].slug } },
      data: { activa: false },
    });
    try {
      const res = await request(prueba.servidor).get(RUTA).expect(200);
      expect(res.body.total).toBe(CARRERAS_UNSCH.length - 1);
      expect((res.body.items as Opcion[]).map((c) => c.nombre)).not.toContain(
        CARRERAS_UNSCH[0].nombre,
      );
    } finally {
      await prueba.prisma.carrera.update({
        where: { universidadId_slug: { universidadId: unsch.id, slug: CARRERAS_UNSCH[0].slug } },
        data: { activa: true },
      });
    }
  });

  it.each([
    [{ tamano: 101 }, 'tamano'],
    [{ tamano: 0 }, 'tamano'],
    [{ pagina: 0 }, 'pagina'],
    [{ pagina: 'uno' }, 'pagina'],
  ])('rechaza %j con 422 validacion', async (query, campo) => {
    const res = await request(prueba.servidor).get(RUTA).query(query).expect(422);
    expect(res.headers['content-type']).toMatch(/^application\/problem\+json/);
    expect(res.body.code).toBe('validacion');
    expect((res.body.errors as { campo: string }[]).map((e) => e.campo)).toContain(campo);
  });

  it('rechaza parámetros desconocidos', async () => {
    const res = await request(prueba.servidor).get(RUTA).query({ orden: 'desc' }).expect(422);
    expect(res.body.errors).toEqual([{ campo: 'orden', mensaje: 'Este campo no está permitido.' }]);
  });

  it('responde la política de caché edge del contrato', async () => {
    const res = await request(prueba.servidor).get(RUTA).expect(200);
    expect(res.headers['cache-control']).toBe('public, s-maxage=300, stale-while-revalidate=60');
  });

  it('guarda la página en Redis con la clave del contrato y TTL de 5 minutos', async () => {
    await request(prueba.servidor).get(RUTA).query({ pagina: 2, tamano: 5 }).expect(200);
    const clave = 'catalogo:unsch:opciones:p2:t5';
    expect(await prueba.redis.cliente.exists(clave)).toBe(1);
    const ttl = await prueba.redis.cliente.ttl(clave);
    expect(ttl).toBeGreaterThan(290);
    expect(ttl).toBeLessThanOrEqual(300);
  });

  it('filtra por universidad: cada una ve solo sus carreras', async () => {
    const otra = await crearSegundaUniversidad(prueba.app);
    const res = await request(prueba.servidor)
      .get(RUTA)
      .query({ universidad: otra.slug })
      .expect(200);
    expect(res.body.total).toBe(1);
    expect(res.body.items[0].nombre).toBe('Carrera de Prueba');
  });

  it('una universidad inexistente responde 404 no_encontrado', async () => {
    const res = await request(prueba.servidor)
      .get(RUTA)
      .query({ universidad: 'no-existe' })
      .expect(404);
    expect(res.body.code).toBe('no_encontrado');
  });
});
