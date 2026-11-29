import request from 'supertest';
import { type AppDePrueba, crearApp } from './utils/crear-app';

describe('Salud y convenciones HTTP (integración)', () => {
  let prueba: AppDePrueba;

  beforeAll(async () => {
    prueba = await crearApp();
  });

  afterAll(async () => {
    await prueba.cerrar();
  });

  it('GET /health responde 200 con database y redis up', async () => {
    const res = await request(prueba.servidor).get('/health').expect(200);

    expect(res.body).toMatchObject({
      status: 'ok',
      info: { database: { status: 'up' }, redis: { status: 'up' } },
    });
  });

  it('/health queda fuera del prefijo /api/v1', async () => {
    await request(prueba.servidor).get('/api/v1/health').expect(404);
  });

  it('toda respuesta lleva X-Request-Id y reutiliza el recibido si es válido', async () => {
    const generado = await request(prueba.servidor).get('/health');
    expect(generado.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);

    const propio = await request(prueba.servidor)
      .get('/health')
      .set('X-Request-Id', 'mi-request-id-123');
    expect(propio.headers['x-request-id']).toBe('mi-request-id-123');

    const invalido = await request(prueba.servidor)
      .get('/health')
      .set('X-Request-Id', 'con espacios <script>');
    expect(invalido.headers['x-request-id']).not.toBe('con espacios <script>');
  });

  it('una ruta inexistente responde 404 en formato Problem Details', async () => {
    const res = await request(prueba.servidor).get('/api/v1/ruta-que-no-existe').expect(404);

    expect(res.headers['content-type']).toMatch(/^application\/problem\+json/);
    expect(res.body).toEqual({
      type: '/problemas/no_encontrado',
      title: 'No encontrado',
      status: 404,
      detail: 'No encontramos lo que buscas.',
      instance: '/api/v1/ruta-que-no-existe',
      requestId: res.headers['x-request-id'],
      code: 'no_encontrado',
    });
  });

  it('responde Cache-Control: no-store por defecto, también en los errores', async () => {
    const ok = await request(prueba.servidor).get('/health');
    expect(ok.headers['cache-control']).toBe('no-store');

    const error = await request(prueba.servidor).get('/api/v1/ruta-que-no-existe');
    expect(error.headers['cache-control']).toBe('no-store');
  });

  it('/health es pública: un token inválido no la bloquea', async () => {
    await request(prueba.servidor)
      .get('/health')
      .set('Authorization', 'Bearer token-invalido')
      .expect(200);
  });

  it('aplica las cabeceras de seguridad de helmet', async () => {
    const res = await request(prueba.servidor).get('/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});
