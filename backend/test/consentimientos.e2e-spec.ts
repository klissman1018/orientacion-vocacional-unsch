import { Controller, Get } from '@nestjs/common';
import request from 'supertest';
import { DocumentosLegalesService } from '../src/modules/auth/application/documentos-legales.service';
import { SesionService } from '../src/modules/auth/application/sesion.service';
import { Roles } from '../src/shared/auth/decoradores';
import { TODOS_LOS_ROLES } from '../src/shared/auth/tipos';
import { type AppDePrueba, crearApp } from './utils/crear-app';
import { iniciarSesionComo } from './utils/fabricas';
import { limpiar } from './utils/limpiar';

/**
 * Ruta protegida que solo existe en esta prueba: no permite pendientes, como cualquier ruta
 * normal. Cuando exista `GET /perfil` (US4), esta prueba puede usarla en su lugar.
 */
@Controller('prueba-protegida')
class RutaProtegidaDePrueba {
  @Get()
  @Roles(...TODOS_LOS_ROLES)
  ver() {
    return { ok: true };
  }
}

const decodificar = (token: string) =>
  JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()) as {
    pend: { dcp: boolean; docs: boolean };
  };

describe('Documentos legales y consentimientos (integración)', () => {
  let prueba: AppDePrueba;

  beforeAll(async () => {
    prueba = await crearApp({ controladores: [RutaProtegidaDePrueba] });
  });

  beforeEach(async () => {
    await limpiar(prueba.prisma, prueba.redis);
  });

  afterAll(async () => {
    await prueba.cerrar();
  });

  it('GET /documentos-legales/vigentes es público y cacheable en el edge', async () => {
    const res = await request(prueba.servidor)
      .get('/api/v1/documentos-legales/vigentes')
      .expect(200);

    expect(res.headers['cache-control']).toBe('public, s-maxage=600, stale-while-revalidate=60');
    expect(res.body).toMatchObject({
      terminos: {
        version: 1,
        titulo: expect.any(String),
        contenido: expect.stringContaining('Ley N.° 29733'),
      },
      privacidad: { version: 1, publicadoAt: expect.any(String) },
    });
  });

  it('una universidad inexistente → 404', async () => {
    await request(prueba.servidor)
      .get('/api/v1/documentos-legales/vigentes')
      .query({ universidad: 'no-existe' })
      .expect(404);
  });

  it('al publicar una versión nueva, se pide aceptarla y luego se conserva el historial', async () => {
    const sesion = await iniciarSesionComo(prueba.app, 'postulante');
    const unsch = await prueba.prisma.universidad.findUniqueOrThrow({ where: { slug: 'unsch' } });

    // Se publica terminos v2 (el servicio también invalida la caché de vigentes).
    await prueba.app
      .get(DocumentosLegalesService)
      .publicar(unsch.id, 'terminos', '# Términos v2\n\nCambiamos algo.');

    const vigentes = await request(prueba.servidor).get('/api/v1/documentos-legales/vigentes');
    expect(vigentes.body.terminos.version).toBe(2);

    // La sesión ya muestra el documento pendiente.
    const enSesion = await request(prueba.servidor)
      .get('/api/v1/auth/sesion')
      .set('Authorization', `Bearer ${sesion.accessToken}`)
      .expect(200);
    expect(enSesion.body.documentosPendientes).toEqual([
      { tipo: 'terminos', version: 2, versionAceptada: 1 },
    ]);

    // Un token nuevo (como en el siguiente ingreso o refresh) lleva el pendiente y bloquea.
    const conPendiente = await prueba.app
      .get(SesionService)
      .emitir(sesion.usuario.id, sesion.sid, 'app');
    expect(decodificar(conPendiente.accessToken).pend.docs).toBe(true);
    const bloqueada = await request(prueba.servidor)
      .get('/api/v1/prueba-protegida')
      .set('Authorization', `Bearer ${conPendiente.accessToken}`)
      .expect(403);
    expect(bloqueada.body.code).toBe('consentimiento_requerido');

    // Aceptar con una versión que no es la vigente → 409.
    const viejo = await request(prueba.servidor)
      .post('/api/v1/consentimientos')
      .set('Authorization', `Bearer ${conPendiente.accessToken}`)
      .send({ terminosVersion: 1, privacidadVersion: 1 })
      .expect(409);
    expect(viejo.body.code).toBe('version_desactualizada');

    // Aceptar v2 devuelve la sesión con un token renovado sin pendientes.
    const aceptado = await request(prueba.servidor)
      .post('/api/v1/consentimientos')
      .set('Authorization', `Bearer ${conPendiente.accessToken}`)
      .send({ terminosVersion: 2, privacidadVersion: 1 })
      .expect(200);
    expect(aceptado.body.usuario.documentosPendientes).toEqual([]);
    expect(decodificar(aceptado.body.accessToken).pend.docs).toBe(false);

    await request(prueba.servidor)
      .get('/api/v1/prueba-protegida')
      .set('Authorization', `Bearer ${aceptado.body.accessToken}`)
      .expect(200);

    // Solo inserción: se conservan v1 y v2 de términos; privacidad no se duplicó.
    const filas = await prueba.prisma.consentimiento.findMany({
      where: { usuarioId: sesion.usuario.id },
      orderBy: { aceptadoAt: 'asc' },
    });
    expect(filas.filter((f) => f.tipo === 'terminos').map((f) => f.versionDocumento)).toEqual([
      '1',
      '2',
    ]);
    expect(filas.filter((f) => f.tipo === 'privacidad')).toHaveLength(1);
    expect(
      await prueba.prisma.auditoria.count({ where: { accion: 'consentimiento_aceptado' } }),
    ).toBe(1);
  });

  it('sin token, la sesión y los consentimientos responden 401', async () => {
    await request(prueba.servidor).get('/api/v1/auth/sesion').expect(401);
    await request(prueba.servidor)
      .post('/api/v1/consentimientos')
      .send({ terminosVersion: 1, privacidadVersion: 1 })
      .expect(401);
  });
});
