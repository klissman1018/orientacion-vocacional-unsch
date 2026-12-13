import request from 'supertest';
import { AnonimizarCuentaService } from '../src/modules/auth/application/anonimizar-cuenta.service';
import { AuditoriaService } from '../src/modules/auth/application/auditoria.service';
import { DocumentosLegalesService } from '../src/modules/auth/application/documentos-legales.service';
import { anioActualLima } from '../src/modules/auth/domain/politica-edad';
import { RefreshTokensRepository } from '../src/modules/auth/infrastructure/refresh-tokens.repository';
import { CUESTIONARIO_VIGENTE } from '../src/modules/test-vocacional/domain/cuestionario-riasec-v1';
import { type AppDePrueba, crearApp } from './utils/crear-app';
import { iniciarSesionComo } from './utils/fabricas';
import { limpiar } from './utils/limpiar';

const BASE = '/api/v1/test-vocacional';

/** Respuestas con un valor fijo por dimensión. */
function respuestasCon(valores: Record<string, number>): number[] {
  return CUESTIONARIO_VIGENTE.items.map((item) => valores[item.dimension]!);
}

/** Perfil social: S alto, luego A e I. */
const SOCIAL = respuestasCon({ R: 1, I: 3, A: 4, S: 5, E: 2, C: 1 });
/** Perfil realista-investigador: R e I altos, luego C. */
const REALISTA = respuestasCon({ R: 5, I: 4, A: 1, S: 1, E: 2, C: 3 });

describe('Test vocacional RIASEC (integración)', () => {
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

  const autorizado = (token: string) => ({ Authorization: `Bearer ${token}` });

  it('sin sesión → 401; orientador y administrador → 403', async () => {
    await request(prueba.servidor).get(`${BASE}/cuestionario`).expect(401);
    for (const rol of ['orientador', 'administrador'] as const) {
      const { accessToken } = await iniciarSesionComo(prueba.app, rol);
      await request(prueba.servidor)
        .get(`${BASE}/cuestionario`)
        .set(autorizado(accessToken))
        .expect(403);
      await request(prueba.servidor)
        .post(`${BASE}/respuestas`)
        .set(autorizado(accessToken))
        .send({ version: 'riasec-v1', respuestas: SOCIAL })
        .expect(403);
      await request(prueba.servidor)
        .get(`${BASE}/resultado`)
        .set(autorizado(accessToken))
        .expect(403);
    }
  });

  it('GET cuestionario: 42 ítems sin la dimensión y no-store', async () => {
    const { accessToken } = await iniciarSesionComo(prueba.app, 'estudiante');
    const res = await request(prueba.servidor)
      .get(`${BASE}/cuestionario`)
      .set(autorizado(accessToken))
      .expect(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body.version).toBe('riasec-v1');
    expect(res.body.escala).toHaveLength(5);
    expect(res.body.items).toHaveLength(42);
    expect(Object.keys(res.body.items[0]).sort()).toEqual(['id', 'texto']);
  });

  it('flujo completo: 404 sin resultado → enviar → leer → repetir reemplaza', async () => {
    const { accessToken, usuario } = await iniciarSesionComo(prueba.app, 'postulante');

    const vacio = await request(prueba.servidor)
      .get(`${BASE}/resultado`)
      .set(autorizado(accessToken))
      .expect(404);
    expect(vacio.body.code).toBe('sin_resultado');

    const enviado = await request(prueba.servidor)
      .post(`${BASE}/respuestas`)
      .set(autorizado(accessToken))
      .send({ version: 'riasec-v1', respuestas: SOCIAL })
      .expect(201);
    expect(enviado.headers['cache-control']).toBe('no-store');
    expect(enviado.body).toMatchObject({
      version: 'riasec-v1',
      codigo: 'SAI',
      empates: [],
      pocoDiferenciado: false,
      puntajes: { R: 0, I: 50, A: 75, S: 100, E: 25, C: 0 },
    });
    expect(enviado.body.carreras.length).toBeGreaterThan(0);
    expect(enviado.body.carreras.length).toBeLessThanOrEqual(5);
    expect(enviado.body.carreras[0]).toEqual({
      id: expect.any(String),
      nombre: expect.any(String),
      codigo: expect.stringMatching(/^[RIASEC]{3}$/),
    });
    const nombres: string[] = enviado.body.carreras.map((c: { nombre: string }) => c.nombre);
    expect(nombres.some((n) => n.startsWith('Educación'))).toBe(true);

    const leido = await request(prueba.servidor)
      .get(`${BASE}/resultado`)
      .set(autorizado(accessToken))
      .expect(200);
    expect(leido.headers['cache-control']).toBe('no-store');
    expect(leido.body).toEqual(enviado.body);

    const repetido = await request(prueba.servidor)
      .post(`${BASE}/respuestas`)
      .set(autorizado(accessToken))
      .send({ version: 'riasec-v1', respuestas: REALISTA })
      .expect(201);
    expect(repetido.body.codigo).toBe('RIC');

    const filas = await prueba.prisma.resultadoTest.findMany({ where: { usuarioId: usuario.id } });
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({ codigo: 'RIC', respuestas: REALISTA });

    // Auditoría: un evento por envío, sin puntajes, código ni respuestas.
    const eventos = await prueba.prisma.auditoria.findMany({
      where: { usuarioId: usuario.id, accion: 'test_completado' },
    });
    expect(eventos).toHaveLength(2);
    for (const evento of eventos) {
      expect(JSON.stringify(evento.cambios)).not.toMatch(/SAI|RIC|puntajes|respuestas/);
    }
  });

  it('cada usuario ve solo su resultado', async () => {
    const ana = await iniciarSesionComo(prueba.app, 'postulante');
    const beto = await iniciarSesionComo(prueba.app, 'estudiante');
    await request(prueba.servidor)
      .post(`${BASE}/respuestas`)
      .set(autorizado(ana.accessToken))
      .send({ version: 'riasec-v1', respuestas: SOCIAL })
      .expect(201);

    await request(prueba.servidor)
      .get(`${BASE}/resultado`)
      .set(autorizado(beto.accessToken))
      .expect(404);
  });

  it.each([
    ['faltan respuestas', { version: 'riasec-v1', respuestas: SOCIAL.slice(1) }],
    ['sobran respuestas', { version: 'riasec-v1', respuestas: [...SOCIAL, 3] }],
    ['valor fuera de 1–5', { version: 'riasec-v1', respuestas: [6, ...SOCIAL.slice(1)] }],
    ['decimal', { version: 'riasec-v1', respuestas: [2.5, ...SOCIAL.slice(1)] }],
    ['sin versión', { respuestas: SOCIAL }],
    ['campo de más', { version: 'riasec-v1', respuestas: SOCIAL, usuarioId: 'otro' }],
  ])('POST inválido (%s) → 422 validacion', async (_caso, cuerpo) => {
    const { accessToken } = await iniciarSesionComo(prueba.app, 'postulante');
    const res = await request(prueba.servidor)
      .post(`${BASE}/respuestas`)
      .set(autorizado(accessToken))
      .send(cuerpo)
      .expect(422);
    expect(res.body.code).toBe('validacion');
    expect(await prueba.prisma.resultadoTest.count()).toBe(0);
  });

  it('una versión de cuestionario distinta → 422 version_cuestionario_desactualizada', async () => {
    const { accessToken } = await iniciarSesionComo(prueba.app, 'postulante');
    const res = await request(prueba.servidor)
      .post(`${BASE}/respuestas`)
      .set(autorizado(accessToken))
      .send({ version: 'riasec-v0', respuestas: SOCIAL })
      .expect(422);
    expect(res.body.code).toBe('version_cuestionario_desactualizada');
  });

  it('un perfil plano es válido, pero poco diferenciado y sin carreras', async () => {
    const { accessToken } = await iniciarSesionComo(prueba.app, 'postulante');
    const res = await request(prueba.servidor)
      .post(`${BASE}/respuestas`)
      .set(autorizado(accessToken))
      .send({ version: 'riasec-v1', respuestas: Array(42).fill(3) })
      .expect(201);
    expect(res.body).toMatchObject({
      codigo: 'RIA',
      pocoDiferenciado: true,
      carreras: [],
      empates: ['R', 'I', 'A', 'S', 'E', 'C'],
    });
  });

  it('la semilla carga el perfil RIASEC de las 31 carreras', async () => {
    expect(await prueba.prisma.carreraDimension.count()).toBe(31 * 6);
  });

  it('anonimizar la cuenta borra su resultado (FR-013)', async () => {
    const { accessToken, usuario } = await iniciarSesionComo(prueba.app, 'postulante');
    await request(prueba.servidor)
      .post(`${BASE}/respuestas`)
      .set(autorizado(accessToken))
      .send({ version: 'riasec-v1', respuestas: SOCIAL })
      .expect(201);
    await prueba.prisma.usuario.update({
      where: { id: usuario.id },
      data: {
        estado: 'pendiente_eliminacion',
        eliminacionSolicitadaAt: new Date(Date.now() - 8 * 86_400_000),
        anonimizarDesde: new Date(Date.now() - 86_400_000),
      },
    });

    const servicio = new AnonimizarCuentaService(
      prueba.prisma,
      prueba.app.get(AuditoriaService),
      prueba.app.get(RefreshTokensRepository),
    );
    expect(await servicio.anonimizarSiVencida(usuario.id)).toBe(true);
    expect(await prueba.prisma.resultadoTest.count({ where: { usuarioId: usuario.id } })).toBe(0);
  });
});

describe('Reconsentimiento de la privacidad v2 con tutor (FR-012, integración)', () => {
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

  async function publicarPrivacidadV2(): Promise<void> {
    const unsch = await prueba.prisma.universidad.findUniqueOrThrow({ where: { slug: 'unsch' } });
    await prueba.app
      .get(DocumentosLegalesService)
      .publicar(unsch.id, 'privacidad', '# Política de privacidad\n\nAgrega el test vocacional.');
  }

  const aceptar = (token: string, cuerpo: object) =>
    request(prueba.servidor)
      .post('/api/v1/consentimientos')
      .set({ Authorization: `Bearer ${token}` })
      .send({ terminosVersion: 1, privacidadVersion: 2, ...cuerpo });

  it('un menor debe declarar a su tutor; queda el consentimiento tutor v2', async () => {
    const menor = await iniciarSesionComo(prueba.app, 'postulante', {
      anio: anioActualLima() - 15,
    });
    await publicarPrivacidadV2();

    const sesion = await request(prueba.servidor)
      .get('/api/v1/auth/sesion')
      .set({ Authorization: `Bearer ${menor.accessToken}` })
      .expect(200);
    expect(sesion.body.requiereTutor).toBe(true);

    const sinDeclaracion = await aceptar(menor.accessToken, {}).expect(422);
    expect(sinDeclaracion.body.code).toBe('tutor_requerido');

    const aceptado = await aceptar(menor.accessToken, { declaracionTutor: true }).expect(200);
    expect(aceptado.body.usuario.documentosPendientes).toEqual([]);
    expect(aceptado.body.usuario.requiereTutor).toBe(false);

    const tutor = await prueba.prisma.consentimiento.findMany({
      where: { usuarioId: menor.usuario.id, tipo: 'tutor' },
    });
    expect(tutor).toHaveLength(1);
    expect(tutor[0]).toMatchObject({ versionDocumento: '2', documentoId: null });
  });

  it('un adulto acepta sin declaración y no se crea consentimiento de tutor', async () => {
    const adulto = await iniciarSesionComo(prueba.app, 'estudiante', { anio: 1995 });
    await publicarPrivacidadV2();

    const aceptado = await aceptar(adulto.accessToken, {}).expect(200);
    expect(aceptado.body.usuario.documentosPendientes).toEqual([]);
    expect(
      await prueba.prisma.consentimiento.count({
        where: { usuarioId: adulto.usuario.id, tipo: 'tutor' },
      }),
    ).toBe(0);
  });
});
