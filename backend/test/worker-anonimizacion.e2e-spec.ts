import type { Job } from 'bullmq';
import request from 'supertest';
import { v7 as uuidv7 } from 'uuid';
import { AnonimizarCuentaService } from '../src/modules/auth/application/anonimizar-cuenta.service';
import { AuditoriaService } from '../src/modules/auth/application/auditoria.service';
import { anioActualLima } from '../src/modules/auth/domain/politica-edad';
import { RefreshTokensRepository } from '../src/modules/auth/infrastructure/refresh-tokens.repository';
import { AnonimizacionProcessor } from '../src/modules/auth/jobs/anonimizacion.processor';
import { TRABAJOS_CUENTAS } from '../src/shared/colas/colas.module';
import { type AppDePrueba, crearApp } from './utils/crear-app';
import { crearUsuario } from './utils/fabricas';
import { limpiar } from './utils/limpiar';

const DIA_MS = 24 * 60 * 60 * 1000;

type Situacion = 'vencida' | 'no_vencida' | 'cancelada';

describe('Worker de anonimización (integración)', () => {
  let prueba: AppDePrueba;
  let servicio: AnonimizarCuentaService;
  let procesador: AnonimizacionProcessor;

  beforeAll(async () => {
    prueba = await crearApp();
    servicio = new AnonimizarCuentaService(
      prueba.prisma,
      prueba.app.get(AuditoriaService),
      prueba.app.get(RefreshTokensRepository),
    );
    procesador = new AnonimizacionProcessor(servicio);
  });

  beforeEach(async () => {
    await limpiar(prueba.prisma, prueba.redis);
  });

  afterAll(async () => {
    await prueba.cerrar();
  });

  /** Ejecuta el procesador directamente, como lo haría el worker de BullMQ. */
  const procesar = (name: string, data: object = {}) =>
    procesador.process({ id: 'prueba', name, data } as Job);

  /**
   * Cuenta con perfil completo, consentimiento de tutor, auditoría con IP y un refresh token,
   * en la situación pedida respecto de su eliminación.
   */
  async function cuenta(situacion: Situacion) {
    const carrera = await prueba.prisma.carrera.findFirstOrThrow();
    const { usuario } = await crearUsuario(prueba.app, { rol: 'estudiante', anio: 2009 });
    await prueba.prisma.perfil.update({
      where: { usuarioId: usuario.id },
      data: {
        nombres: 'Ana',
        apellidos: 'Quispe',
        colegioProcedencia: 'IE Mariscal Cáceres',
        carreraId: carrera.id,
        ciclo: 3,
        preferencias: { modalidad: 'presencial', sede: 'ayacucho', notificaciones: true },
      },
    });
    await prueba.prisma.consentimiento.create({
      data: {
        universidadId: usuario.universidadId,
        usuarioId: usuario.id,
        tipo: 'tutor',
        versionDocumento: '1',
        ip: '10.0.0.7',
        emailTutor: 'mama.de.ana@correo.com',
      },
    });
    await prueba.prisma.auditoria.create({
      data: {
        universidadId: usuario.universidadId,
        usuarioId: usuario.id,
        accion: 'login_exitoso',
        ip: '10.0.0.7',
      },
    });
    await prueba.prisma.refreshToken.create({
      data: {
        usuarioId: usuario.id,
        familiaId: uuidv7(),
        tokenHash: uuidv7(),
        expiraAt: new Date(Date.now() + DIA_MS),
        familiaExpiraAt: new Date(Date.now() + DIA_MS),
      },
    });

    const ahora = Date.now();
    if (situacion !== 'cancelada') {
      await prueba.prisma.usuario.update({
        where: { id: usuario.id },
        data: {
          estado: 'pendiente_eliminacion',
          eliminacionSolicitadaAt: new Date(ahora - 8 * DIA_MS),
          anonimizarDesde:
            situacion === 'vencida' ? new Date(ahora - DIA_MS) : new Date(ahora + 6 * DIA_MS),
        },
      });
    }
    return usuario;
  }

  async function leer(id: string) {
    return prueba.prisma.usuario.findUniqueOrThrow({
      where: { id },
      include: { perfil: true, consentimientos: true, refreshTokens: true },
    });
  }

  async function expectIntacta(id: string) {
    const usuario = await leer(id);
    expect(usuario.estado).not.toBe('anonimizada');
    expect(usuario.email).not.toBeNull();
    expect(usuario.passwordHash).not.toBeNull();
    expect(usuario.perfil).toMatchObject({ nombres: 'Ana', apellidos: 'Quispe', ciclo: 3 });
    expect(usuario.consentimientos.find((c) => c.tipo === 'tutor')?.emailTutor).toBe(
      'mama.de.ana@correo.com',
    );
    expect(usuario.refreshTokens).toHaveLength(1);
  }

  describe('anonimización', () => {
    it('una cuenta vencida queda anonimizada y conserva la constancia de sus consentimientos', async () => {
      const original = await cuenta('vencida');
      const consentimientosAntes = await prueba.prisma.consentimiento.findMany({
        where: { usuarioId: original.id },
        orderBy: { id: 'asc' },
      });

      await procesar(TRABAJOS_CUENTAS.anonimizarVencidas);

      const usuario = await leer(original.id);
      expect(usuario).toMatchObject({
        estado: 'anonimizada',
        email: null,
        passwordHash: null,
        anonimizadaAt: expect.any(Date),
        deletedAt: expect.any(Date),
      });
      expect(usuario.perfil).toMatchObject({
        nombres: null,
        apellidos: null,
        anioNacimiento: null,
        colegioProcedencia: null,
        carreraId: null,
        ciclo: null,
        preferencias: {},
      });
      expect(usuario.refreshTokens).toEqual([]);

      // FR-032: se conservan tipo, versión y fecha; sin IP ni correo del tutor.
      const despues = [...usuario.consentimientos].sort((a, b) => a.id.localeCompare(b.id));
      expect(despues).toHaveLength(consentimientosAntes.length);
      despues.forEach((c, i) => {
        expect(c).toMatchObject({
          tipo: consentimientosAntes[i].tipo,
          versionDocumento: consentimientosAntes[i].versionDocumento,
          aceptadoAt: consentimientosAntes[i].aceptadoAt,
          documentoId: consentimientosAntes[i].documentoId,
          ip: null,
          emailTutor: null,
        });
      });

      // Ningún dato personal queda en las filas del usuario.
      const filas = JSON.stringify(usuario);
      for (const dato of ['Ana', 'Quispe', 'Mariscal', 'mama.de.ana', original.email!]) {
        expect(filas).not.toContain(dato);
      }
    });

    it('después, el mismo correo se puede registrar de nuevo → 201 con un id nuevo', async () => {
      const original = await cuenta('vencida');
      await procesar(TRABAJOS_CUENTAS.anonimizarVencidas);

      const res = await request(prueba.servidor)
        .post('/api/v1/auth/registro')
        .send({
          rol: 'postulante',
          email: original.email,
          password: 'otraClave2026',
          anioNacimiento: anioActualLima() - 20,
          consentimientos: { terminosVersion: 1, privacidadVersion: 1 },
        })
        .expect(201);
      expect(res.body.usuario.id).not.toBe(original.id);
      expect(res.body.usuario.email).toBe(original.email);
      // Y el inicio de sesión con la cuenta anonimizada no es posible: solo existe la nueva.
      expect(await prueba.prisma.usuario.count({ where: { email: original.email } })).toBe(1);
    });

    it('una cuenta no vencida no se toca', async () => {
      const usuario = await cuenta('no_vencida');
      await procesar(TRABAJOS_CUENTAS.anonimizarVencidas);
      await expectIntacta(usuario.id);
      expect((await leer(usuario.id)).estado).toBe('pendiente_eliminacion');
    });

    it('una cuenta cancelada (activa de nuevo) no se toca', async () => {
      const usuario = await cuenta('cancelada');
      await procesar(TRABAJOS_CUENTAS.anonimizarVencidas);
      await expectIntacta(usuario.id);
      expect((await leer(usuario.id)).estado).toBe('activa');
    });

    it('anonimizar-cuenta solo anonimiza la cuenta indicada si ya venció', async () => {
      const vencida = await cuenta('vencida');
      const otraVencida = await cuenta('vencida');
      const noVencida = await cuenta('no_vencida');
      const cancelada = await cuenta('cancelada');

      await procesar(TRABAJOS_CUENTAS.anonimizarCuenta, { usuarioId: vencida.id });
      await procesar(TRABAJOS_CUENTAS.anonimizarCuenta, { usuarioId: noVencida.id });
      await procesar(TRABAJOS_CUENTAS.anonimizarCuenta, { usuarioId: cancelada.id });

      expect((await leer(vencida.id)).estado).toBe('anonimizada');
      expect((await leer(otraVencida.id)).estado).toBe('pendiente_eliminacion');
      await expectIntacta(noVencida.id);
      await expectIntacta(cancelada.id);
    });

    it('un trabajo desconocido falla (para que se vea en el log y en Sentry)', async () => {
      await expect(procesar('trabajo-inexistente')).rejects.toThrow();
    });
  });

  describe('robustez', () => {
    it('dos ejecuciones simultáneas no procesan dos veces la misma cuenta y repetir es idempotente', async () => {
      const cuentas = [];
      for (let i = 0; i < 6; i += 1) cuentas.push(await cuenta('vencida'));

      const [a, b] = await Promise.all([
        servicio.anonimizarVencidas(),
        servicio.anonimizarVencidas(),
      ]);
      expect(a + b).toBe(cuentas.length);

      // Una segunda vuelta no encuentra nada que hacer.
      expect(await servicio.anonimizarVencidas()).toBe(0);
      await procesar(TRABAJOS_CUENTAS.anonimizarVencidas);

      for (const { id } of cuentas) {
        expect((await leer(id)).estado).toBe('anonimizada');
        const registros = await prueba.prisma.auditoria.count({
          where: { usuarioId: id, accion: 'cuenta_anonimizada' },
        });
        expect(registros).toBe(1);
      }
    });

    it('lotes pequeños procesan todas las cuentas vencidas', async () => {
      for (let i = 0; i < 5; i += 1) await cuenta('vencida');
      expect(await servicio.anonimizarVencidas(2)).toBe(5);
      expect(await prueba.prisma.usuario.count({ where: { estado: 'anonimizada' } })).toBe(5);
    });

    it('registra una fila cuenta_anonimizada y deja sin IP la auditoría anterior del usuario', async () => {
      const usuario = await cuenta('vencida');
      const ajeno = await cuenta('cancelada');
      await procesar(TRABAJOS_CUENTAS.anonimizarVencidas);

      const filas = await prueba.prisma.auditoria.findMany({ where: { usuarioId: usuario.id } });
      expect(filas.filter((f) => f.accion === 'cuenta_anonimizada')).toHaveLength(1);
      expect(filas.every((f) => f.ip === null)).toBe(true);
      // La auditoría de otras personas no cambia.
      const delAjeno = await prueba.prisma.auditoria.findMany({ where: { usuarioId: ajeno.id } });
      expect(delAjeno.every((f) => f.ip === '10.0.0.7')).toBe(true);
    });
  });

  describe('limpieza', () => {
    it('borra los refresh_tokens vencidos hace más de 1 día y conserva los demás', async () => {
      const { usuario } = await crearUsuario(prueba.app);
      const ahora = Date.now();
      const token = (expiraAt: number) =>
        prueba.prisma.refreshToken.create({
          data: {
            usuarioId: usuario.id,
            familiaId: uuidv7(),
            tokenHash: uuidv7(),
            expiraAt: new Date(expiraAt),
            familiaExpiraAt: new Date(expiraAt),
          },
        });
      const viejo = await token(ahora - 2 * DIA_MS);
      const reciente = await token(ahora - DIA_MS / 2);
      const vigente = await token(ahora + DIA_MS);

      await procesar(TRABAJOS_CUENTAS.anonimizarVencidas);

      const restantes = await prueba.prisma.refreshToken.findMany({
        where: { usuarioId: usuario.id },
      });
      expect(restantes.map((t) => t.id).sort()).toEqual([reciente.id, vigente.id].sort());
      expect(restantes.some((t) => t.id === viejo.id)).toBe(false);
    });
  });
});
