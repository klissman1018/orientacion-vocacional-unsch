import request from 'supertest';
import { type AppDePrueba, crearApp } from './utils/crear-app';
import { limpiar } from './utils/limpiar';

/**
 * Lo que el borde de Cloudflare puede guardar (F02, T054): solo las respuestas correctas de las
 * rutas públicas, sin cookies. La regla del borde respeta el `Cache-Control` de la API.
 */
describe('Caché del borde (integración)', () => {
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

  const RUTAS = ['/api/v1/carreras/opciones', '/api/v1/documentos-legales/vigentes'];

  it.each(RUTAS)('%s es cacheable en el borde y no envía cookies', async (ruta) => {
    const res = await request(prueba.servidor).get(ruta).expect(200);
    expect(res.headers['cache-control']).toMatch(/^public, s-maxage=\d+/);
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  it.each(
    RUTAS.flatMap((ruta): [string, string, number][] => [
      [ruta, 'universidad=no-existe', 404],
      [ruta, 'parametro=desconocido', 422],
    ]),
  )('%s?%s responde %i sin caché', async (ruta, consulta, estado) => {
    const res = await request(prueba.servidor).get(`${ruta}?${consulta}`).expect(estado);
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('GET /auth/sesion responde no-store', async () => {
    const res = await request(prueba.servidor).get('/api/v1/auth/sesion').expect(401);
    expect(res.headers['cache-control']).toBe('no-store');
  });
});
