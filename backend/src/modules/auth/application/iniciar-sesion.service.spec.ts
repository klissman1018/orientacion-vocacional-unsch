import bcrypt from 'bcrypt';
import { validarConfiguracion } from '../../../shared/config/configuracion';
import { ProblemaException } from '../../../shared/errores/problema.exception';
import { ejecutarConContexto } from '../../../shared/tenant/contexto-peticion';
import type { IntentosStore } from '../infrastructure/intentos.store';
import { hashCorreo } from '../infrastructure/intentos.store';
import type { UsuariosRepository } from '../infrastructure/usuarios.repository';
import type { AuditoriaService } from './auditoria.service';
import { IniciarSesionService } from './iniciar-sesion.service';
import type { SesionService } from './sesion.service';

const config = validarConfiguracion({
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  REDIS_URL: 'redis://localhost:6379',
  JWT_SECRET: 's'.repeat(40),
  BCRYPT_COST: '4',
  LOGIN_RETRASO_MS: '30',
});

const HASH = bcrypt.hashSync('clave1234', 4);
const USUARIO = {
  id: 'u1',
  universidadId: 'unsch',
  email: 'ana@correo.com',
  passwordHash: HASH,
  estado: 'activa',
};

function crear(usuario: Record<string, unknown> | null = USUARIO) {
  const deps = {
    usuarios: {
      buscarPorEmail: jest.fn().mockResolvedValue(usuario),
      registrarAcceso: jest.fn().mockResolvedValue(undefined),
    },
    intentos: {
      consultar: jest.fn().mockResolvedValue({ bloqueadoSeg: 0, retrasoMs: 0 }),
      registrarFallo: jest
        .fn()
        .mockResolvedValue({ fallosEmail: 1, bloqueosNuevos: [], alertaNueva: false }),
      registrarExito: jest.fn().mockResolvedValue(undefined),
    },
    auditoria: { registrar: jest.fn().mockResolvedValue(undefined) },
    sesiones: {
      abrirSesion: jest.fn().mockResolvedValue({ sesion: { accessToken: 't' }, refreshToken: 'r' }),
      abrirSesionRestringida: jest
        .fn()
        .mockResolvedValue({ sesion: { accessToken: 't' }, refreshToken: null, sid: 's' }),
    },
  };
  const servicio = new IniciarSesionService(
    config,
    deps.usuarios as unknown as UsuariosRepository,
    deps.intentos as unknown as IntentosStore,
    deps.auditoria as unknown as AuditoriaService,
    deps.sesiones as unknown as SesionService,
  );
  servicio.onModuleInit();
  return { servicio, deps };
}

const enIp = <T>(fn: () => Promise<T>) => ejecutarConContexto({ ip: '::ffff:10.0.0.1' }, fn);

async function codigoDe(promesa: Promise<unknown>): Promise<string> {
  try {
    await promesa;
  } catch (error) {
    if (error instanceof ProblemaException) return error.codigo;
    throw error;
  }
  throw new Error('No lanzó');
}

describe('IniciarSesionService', () => {
  const EH = hashCorreo('ana@correo.com');

  it('credenciales correctas: limpia el par, actualiza el acceso, audita y abre la sesión', async () => {
    const { servicio, deps } = crear();
    await enIp(() =>
      servicio.iniciarSesion({ email: ' Ana@Correo.com ', password: 'clave1234' }, 'ua'),
    );
    expect(deps.intentos.consultar).toHaveBeenCalledWith(EH, '10.0.0.1');
    expect(deps.intentos.registrarExito).toHaveBeenCalledWith(EH, '10.0.0.1');
    expect(deps.usuarios.registrarAcceso).toHaveBeenCalledWith('u1');
    expect(deps.auditoria.registrar).toHaveBeenCalledWith('login_exitoso', expect.anything());
    expect(deps.sesiones.abrirSesion).toHaveBeenCalledWith('u1', 'ua');
  });

  it('bloqueo activo → 429 con retryAfter, sin comprobar la contraseña', async () => {
    const { servicio, deps } = crear();
    deps.intentos.consultar.mockResolvedValue({ bloqueadoSeg: 640, retrasoMs: 0 });
    const error = await enIp(() =>
      servicio.iniciarSesion({ email: 'ana@correo.com', password: 'clave1234' }).catch((e) => e),
    );
    expect(error).toBeInstanceOf(ProblemaException);
    expect(error.codigo).toBe('cuenta_bloqueada_temporalmente');
    expect(error.opciones.retryAfter).toBe(640);
    expect(deps.usuarios.buscarPorEmail).not.toHaveBeenCalled();
  });

  it('ataque masivo al correo → espera retrasoMs y deja entrar al titular', async () => {
    const { servicio, deps } = crear();
    deps.intentos.consultar.mockResolvedValue({ bloqueadoSeg: 0, retrasoMs: 30 });
    const inicio = Date.now();
    await enIp(() => servicio.iniciarSesion({ email: 'ana@correo.com', password: 'clave1234' }));
    expect(Date.now() - inicio).toBeGreaterThanOrEqual(25);
    expect(deps.sesiones.abrirSesion).toHaveBeenCalled();
  });

  it('correo inexistente → compara con el hash ficticio, registra el fallo y responde 401', async () => {
    const { servicio, deps } = crear(null);
    const compare = jest.spyOn(bcrypt, 'compare');
    expect(
      await codigoDe(
        enIp(() => servicio.iniciarSesion({ email: 'x@correo.com', password: 'clave1234' })),
      ),
    ).toBe('credenciales_invalidas');
    expect(compare).toHaveBeenCalledTimes(1);
    expect(deps.intentos.registrarFallo).toHaveBeenCalled();
    expect(deps.auditoria.registrar).toHaveBeenCalledWith('login_fallido', {
      usuarioId: null,
      universidadId: null,
    });
  });

  it('cuenta anonimizada → 401 genérico', async () => {
    const { servicio } = crear({ ...USUARIO, estado: 'anonimizada', passwordHash: null });
    expect(
      await codigoDe(
        enIp(() => servicio.iniciarSesion({ email: 'ana@correo.com', password: 'clave1234' })),
      ),
    ).toBe('credenciales_invalidas');
  });

  it('contraseña incorrecta: audita el bloqueo nuevo y la alerta con emailHash', async () => {
    const { servicio, deps } = crear();
    deps.intentos.registrarFallo.mockResolvedValue({
      fallosEmail: 50,
      bloqueosNuevos: ['par', 'ip'],
      alertaNueva: true,
    });
    expect(
      await codigoDe(
        enIp(() => servicio.iniciarSesion({ email: 'ana@correo.com', password: 'mala1234' })),
      ),
    ).toBe('credenciales_invalidas');
    const acciones = deps.auditoria.registrar.mock.calls.map(([accion]) => accion);
    expect(acciones).toEqual([
      'login_fallido',
      'login_bloqueado',
      'login_bloqueado',
      'alerta_intentos_masivos',
    ]);
    expect(deps.auditoria.registrar).toHaveBeenLastCalledWith('alerta_intentos_masivos', {
      usuarioId: 'u1',
      universidadId: 'unsch',
      cambios: { emailHash: EH, fallosUltimaHora: 50 },
    });
  });

  it('suspendida con la contraseña correcta → 403 cuenta_suspendida, sin sesión', async () => {
    const { servicio, deps } = crear({ ...USUARIO, estado: 'suspendida' });
    expect(
      await codigoDe(
        enIp(() => servicio.iniciarSesion({ email: 'ana@correo.com', password: 'clave1234' })),
      ),
    ).toBe('cuenta_suspendida');
    expect(deps.sesiones.abrirSesion).not.toHaveBeenCalled();
  });

  it('pendiente de eliminación → token restringido para cancelarla, sin sesión normal (FR-031a)', async () => {
    const { servicio, deps } = crear({ ...USUARIO, estado: 'pendiente_eliminacion' });
    const resultado = await enIp(() =>
      servicio.iniciarSesion({ email: 'ana@correo.com', password: 'clave1234' }),
    );
    expect(resultado.refreshToken).toBeNull();
    expect(deps.sesiones.abrirSesionRestringida).toHaveBeenCalledWith('u1');
    expect(deps.sesiones.abrirSesion).not.toHaveBeenCalled();
    expect(deps.auditoria.registrar).toHaveBeenCalledWith('login_exitoso', {
      usuarioId: 'u1',
      universidadId: 'unsch',
      cambios: { scope: 'cancelar_eliminacion' },
    });
  });

  it('pendiente de eliminación con la contraseña incorrecta → credenciales_invalidas', async () => {
    const { servicio, deps } = crear({ ...USUARIO, estado: 'pendiente_eliminacion' });
    expect(
      await codigoDe(
        enIp(() => servicio.iniciarSesion({ email: 'ana@correo.com', password: 'otra12345' })),
      ),
    ).toBe('credenciales_invalidas');
    expect(deps.sesiones.abrirSesionRestringida).not.toHaveBeenCalled();
  });
});
