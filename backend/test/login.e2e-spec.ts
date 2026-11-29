import { createHash } from 'node:crypto';
import request from 'supertest';
import { type AppDePrueba, crearApp } from './utils/crear-app';
import { crearUsuario, PASSWORD_PRUEBAS } from './utils/fabricas';
import { limpiar } from './utils/limpiar';

const RUTA = '/api/v1/auth/login';
const INCORRECTA = 'otraclave9';

const hashCorreo = (email: string) => createHash('sha256').update(email).digest('hex');

/** JSON de una fila con BigInt, para buscar datos personales en ella. */
const comoTexto = (fila: unknown) =>
  JSON.stringify(fila, (_clave, valor: unknown) =>
    typeof valor === 'bigint' ? valor.toString() : valor,
  );

describe('POST /auth/login (integración)', () => {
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

  /** Con `TRUST_PROXY_HOPS=1` (pruebas), la IP del cliente sale de `X-Forwarded-For`. */
  const ingresar = (email: string, password: string, ip: string) =>
    request(prueba.servidor).post(RUTA).set('X-Forwarded-For', ip).send({ email, password });

  /**
   * Borra los contadores del rate limiting general (@nestjs/throttler, 20/min por IP en el login)
   * y deja los de los intentos fallidos (`login:*`), para comprobar que el 429 viene del bloqueo
   * por intentos y no del throttler.
   */
  async function borrarRateLimiting(): Promise<void> {
    const claves = await prueba.redis.cliente.keys('*');
    const ajenas = claves.filter((clave) => !clave.startsWith('login:'));
    if (ajenas.length > 0) await prueba.redis.cliente.del(...ajenas);
  }

  describe('credenciales', () => {
    it('correctas → 200 con SesionDto y cookie, y se actualiza ultimo_acceso', async () => {
      const { usuario } = await crearUsuario(prueba.app, { email: 'ana@correo.com' });
      expect(usuario.ultimoAcceso).toBeNull();

      const res = await ingresar('  Ana@Correo.COM ', PASSWORD_PRUEBAS, '10.0.0.1').expect(200);
      expect(res.body).toMatchObject({
        accessToken: expect.any(String),
        expiraEn: 900,
        usuario: { id: usuario.id, email: 'ana@correo.com', rol: 'postulante' },
      });
      const cookie = ([] as string[]).concat(res.headers['set-cookie'] ?? []).join(';');
      expect(cookie).toMatch(/rt=[A-Za-z0-9_-]{43}/);
      expect(cookie).toMatch(/HttpOnly/i);
      expect(res.headers['cache-control']).toBe('no-store');

      const actualizado = await prueba.prisma.usuario.findUniqueOrThrow({
        where: { id: usuario.id },
      });
      expect(actualizado.ultimoAcceso).toBeInstanceOf(Date);
      expect(await prueba.prisma.auditoria.count({ where: { accion: 'login_exitoso' } })).toBe(1);

      // El token sirve en una ruta autenticada.
      await request(prueba.servidor)
        .get('/api/v1/auth/sesion')
        .set('Authorization', `Bearer ${res.body.accessToken}`)
        .expect(200);
    });

    it('correo inexistente y contraseña incorrecta → 401 con un cuerpo idéntico y el mismo tiempo', async () => {
      await crearUsuario(prueba.app, { email: 'ana@correo.com' });
      const quitarVariable = (cuerpo: Record<string, unknown>) => {
        const { requestId: _requestId, instance: _instance, ...resto } = cuerpo;
        return resto;
      };

      const inexistente = await ingresar('nadie@correo.com', INCORRECTA, '10.1.0.1').expect(401);
      const incorrecta = await ingresar('ana@correo.com', INCORRECTA, '10.1.0.2').expect(401);
      expect(inexistente.body.code).toBe('credenciales_invalidas');
      expect(quitarVariable(inexistente.body)).toEqual(quitarVariable(incorrecta.body));

      // Tiempos: 10 intentos de cada tipo, cada uno desde otra IP para no tocar los límites.
      const medir = async (email: string, ip: string) => {
        const inicio = performance.now();
        await ingresar(email, INCORRECTA, ip).expect(401);
        return performance.now() - inicio;
      };
      const tiemposInexistente: number[] = [];
      const tiemposIncorrecta: number[] = [];
      for (let i = 0; i < 10; i += 1) {
        tiemposInexistente.push(await medir('nadie@correo.com', `10.2.0.${i + 1}`));
        tiemposIncorrecta.push(await medir('ana@correo.com', `10.3.0.${i + 1}`));
      }
      const mediana = (valores: number[]) => {
        const orden = [...valores].sort((a, b) => a - b);
        return (orden[4] + orden[5]) / 2;
      };
      expect(Math.abs(mediana(tiemposInexistente) - mediana(tiemposIncorrecta))).toBeLessThan(100);
    });

    it('cuenta suspendida con la contraseña correcta → 403 cuenta_suspendida', async () => {
      await crearUsuario(prueba.app, { email: 'sus@correo.com', estado: 'suspendida' });
      const res = await ingresar('sus@correo.com', PASSWORD_PRUEBAS, '10.0.0.9').expect(403);
      expect(res.body.code).toBe('cuenta_suspendida');
      expect(res.headers['set-cookie']).toBeUndefined();
    });

    it('cuenta suspendida con la contraseña incorrecta → 401 genérico (no revela el estado)', async () => {
      await crearUsuario(prueba.app, { email: 'sus@correo.com', estado: 'suspendida' });
      const res = await ingresar('sus@correo.com', INCORRECTA, '10.0.0.9').expect(401);
      expect(res.body.code).toBe('credenciales_invalidas');
    });

    it('cuerpo inválido → 422 validacion', async () => {
      const res = await request(prueba.servidor)
        .post(RUTA)
        .send({ email: 'ana@correo.com' })
        .expect(422);
      expect(res.body.code).toBe('validacion');
    });
  });

  describe('límite correo + IP', () => {
    const A = 'ana@correo.com';
    const B = 'beto@correo.com';

    beforeEach(async () => {
      await crearUsuario(prueba.app, { email: A });
      await crearUsuario(prueba.app, { email: B });
    });

    async function fallar(veces: number, email: string, ip: string) {
      for (let i = 0; i < veces; i += 1) await ingresar(email, INCORRECTA, ip).expect(401);
    }

    it('5 fallos de A desde la IP 1 → el sexto, aunque sea correcto, responde 429 con Retry-After', async () => {
      await fallar(5, A, '10.10.0.1');
      const res = await ingresar(A, PASSWORD_PRUEBAS, '10.10.0.1').expect(429);
      expect(res.body.code).toBe('cuenta_bloqueada_temporalmente');
      const retryAfter = Number(res.headers['retry-after']);
      expect(retryAfter).toBeGreaterThan(890);
      expect(retryAfter).toBeLessThanOrEqual(900);
    });

    it('sin bloqueo para el titular: con ese bloqueo activo, A entra desde la IP 2 → 200', async () => {
      await fallar(5, A, '10.10.0.1');
      await ingresar(A, PASSWORD_PRUEBAS, '10.10.0.1').expect(429);
      await ingresar(A, PASSWORD_PRUEBAS, '10.10.0.2').expect(200);
    });

    it('desde la IP 1, otro correo B (correcto) → 200: el par A + IP 1 no bloquea a B', async () => {
      await fallar(5, A, '10.10.0.1');
      await ingresar(B, PASSWORD_PRUEBAS, '10.10.0.1').expect(200);
    });

    it('un éxito reinicia el contador del par', async () => {
      await fallar(4, A, '10.10.0.1');
      await ingresar(A, PASSWORD_PRUEBAS, '10.10.0.1').expect(200);
      await fallar(4, A, '10.10.0.1');
      await ingresar(A, PASSWORD_PRUEBAS, '10.10.0.1').expect(200);
    });
  });

  describe('límite por IP', () => {
    it('20 fallos desde la IP 3 entre 20 correos → la IP 3 recibe 429 con cualquier correo; desde la IP 4 entran', async () => {
      const correos = Array.from({ length: 21 }, (_v, i) => `persona${i}@correo.com`);
      for (const email of correos) await crearUsuario(prueba.app, { email });

      for (const email of correos.slice(0, 20)) {
        await ingresar(email, INCORRECTA, '10.20.0.3').expect(401);
      }
      expect(await prueba.redis.cliente.exists('login:lock:ip:10.20.0.3')).toBe(1);

      // El rate limiting general (20/min) también cortaría aquí: se borra para comprobar que el
      // 429 viene del bloqueo por intentos, que dura 15 minutos.
      await borrarRateLimiting();
      const res = await ingresar(correos[20], PASSWORD_PRUEBAS, '10.20.0.3').expect(429);
      expect(res.body.code).toBe('cuenta_bloqueada_temporalmente');
      expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);

      await ingresar(correos[0], PASSWORD_PRUEBAS, '10.20.0.4').expect(200);
      await ingresar(correos[20], PASSWORD_PRUEBAS, '10.20.0.4').expect(200);
    });
  });

  describe('límite por correo desde todas las IP', () => {
    it('50 fallos de C desde 50 IP: ningún 429; el titular entra con un retraso ≥ 2 s y hay una sola alerta', async () => {
      const C = 'carla@correo.com';
      await crearUsuario(prueba.app, { email: C });

      for (let i = 1; i <= 50; i += 1) {
        const res = await ingresar(C, INCORRECTA, `10.30.0.${i}`);
        expect(res.status).toBe(401);
      }

      const inicio = performance.now();
      await ingresar(C, PASSWORD_PRUEBAS, '10.40.0.1').expect(200);
      expect(performance.now() - inicio).toBeGreaterThanOrEqual(2000);

      // Un intento fallido más tampoco bloquea ni repite la alerta.
      const otro = await ingresar(C, INCORRECTA, '10.40.0.2');
      expect(otro.status).toBe(401);

      const alertas = await prueba.prisma.auditoria.findMany({
        where: { accion: 'alerta_intentos_masivos' },
      });
      expect(alertas).toHaveLength(1);
      expect(alertas[0].cambios).toMatchObject({ emailHash: hashCorreo(C) });
      expect(comoTexto(alertas[0])).not.toContain('carla');
      expect(comoTexto(alertas[0])).not.toContain('@');
    }, 60_000);
  });

  describe('auditoría', () => {
    it('registra login_fallido y login_bloqueado sin el correo', async () => {
      const { usuario } = await crearUsuario(prueba.app, { email: 'dora@correo.com' });
      await ingresar('nadie@correo.com', INCORRECTA, '10.50.0.1').expect(401);
      for (let i = 0; i < 5; i += 1) {
        await ingresar('dora@correo.com', INCORRECTA, '10.50.0.2').expect(401);
      }
      await ingresar('dora@correo.com', PASSWORD_PRUEBAS, '10.50.0.2').expect(429);

      const fallidos = await prueba.prisma.auditoria.findMany({
        where: { accion: 'login_fallido' },
      });
      expect(fallidos).toHaveLength(6);
      // Con un correo desconocido no hay actor; con uno conocido, sí.
      expect(fallidos.filter((f) => f.usuarioId === null)).toHaveLength(1);
      expect(fallidos.filter((f) => f.usuarioId === usuario.id)).toHaveLength(5);

      const bloqueados = await prueba.prisma.auditoria.findMany({
        where: { accion: 'login_bloqueado' },
      });
      expect(bloqueados).toHaveLength(1);
      expect(bloqueados[0].ip).toBe('10.50.0.2');

      for (const fila of [...fallidos, ...bloqueados]) {
        expect(comoTexto(fila)).not.toContain('@');
      }
    });
  });
});
