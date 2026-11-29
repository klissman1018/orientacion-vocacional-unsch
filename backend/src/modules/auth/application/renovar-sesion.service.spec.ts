import { ProblemaException } from '../../../shared/errores/problema.exception';
import type { RefreshTokensRepository } from '../infrastructure/refresh-tokens.repository';
import type { RevocacionStore } from '../infrastructure/revocacion.store';
import type { UsuariosRepository } from '../infrastructure/usuarios.repository';
import type { AuditoriaService } from './auditoria.service';
import { CambiarPasswordService } from './cambiar-password.service';
import { CerrarSesionService } from './cerrar-sesion.service';
import { RenovarSesionService } from './renovar-sesion.service';
import type { SesionService } from './sesion.service';
import type { TokensService } from './tokens.service';
import bcrypt from 'bcrypt';
import { validarConfiguracion } from '../../../shared/config/configuracion';
import type { PrismaService } from '../../../shared/prisma/prisma.service';

const futuro = () => new Date(Date.now() + 60_000);
const pasado = () => new Date(Date.now() - 1000);

const TOKEN = {
  id: 't1',
  usuarioId: 'u1',
  familiaId: 'f1',
  revocadoAt: null as Date | null,
  revocadoMotivo: null as string | null,
  expiraAt: futuro(),
  familiaExpiraAt: futuro(),
};

async function codigoDe(promesa: Promise<unknown>): Promise<string> {
  try {
    await promesa;
  } catch (error) {
    if (error instanceof ProblemaException) return error.codigo;
    throw error;
  }
  throw new Error('No lanzó');
}

function dependencias(token: Record<string, unknown> | null = TOKEN) {
  return {
    tokens: {
      hashRefresh: jest.fn((t: string) => `h:${t}`),
      generarRefresh: jest.fn(() => ({ token: 'nuevo', hash: 'h:nuevo' })),
      expiracionRefresh: jest.fn(() => futuro()),
    },
    refreshTokens: {
      buscarPorHash: jest.fn().mockResolvedValue(token),
      rotar: jest.fn().mockResolvedValue({ resultado: 'rotado', nuevo: {} }),
      revocarFamilia: jest.fn().mockResolvedValue(1),
      revocarTodasDelUsuario: jest.fn().mockResolvedValue(['f2', 'f3']),
    },
    revocacion: {
      revocarSesion: jest.fn().mockResolvedValue(undefined),
      revocarSesiones: jest.fn().mockResolvedValue(undefined),
    },
    usuarios: {
      buscarPorId: jest.fn().mockResolvedValue({
        id: 'u1',
        universidadId: 'unsch',
        estado: 'activa',
        passwordHash: bcrypt.hashSync('clave1234', 4),
      }),
      actualizarPassword: jest.fn().mockResolvedValue(undefined),
    },
    auditoria: { registrar: jest.fn().mockResolvedValue(undefined) },
    sesiones: { emitir: jest.fn().mockResolvedValue({ accessToken: 'a' }) },
  };
}

function renovador(deps: ReturnType<typeof dependencias>) {
  return new RenovarSesionService(
    deps.tokens as unknown as TokensService,
    deps.refreshTokens as unknown as RefreshTokensRepository,
    deps.revocacion as unknown as RevocacionStore,
    deps.usuarios as unknown as UsuariosRepository,
    deps.auditoria as unknown as AuditoriaService,
    deps.sesiones as unknown as SesionService,
  );
}

describe('RenovarSesionService', () => {
  it('rota el token y emite un access token de la misma familia', async () => {
    const deps = dependencias();
    const resultado = await renovador(deps).renovar('viejo', 'ua');
    expect(deps.refreshTokens.buscarPorHash).toHaveBeenCalledWith('h:viejo');
    expect(deps.refreshTokens.rotar).toHaveBeenCalledWith(
      expect.objectContaining({ tokenHash: 'h:nuevo', userAgent: 'ua' }),
    );
    expect(deps.sesiones.emitir).toHaveBeenCalledWith('u1', 'f1', 'app');
    expect(resultado).toEqual({ sesion: { accessToken: 'a' }, refreshToken: 'nuevo', sid: 'f1' });
  });

  it('sin cookie o con una cookie desconocida → 401', async () => {
    expect(await codigoDe(renovador(dependencias()).renovar(undefined))).toBe('sesion_invalida');
    expect(await codigoDe(renovador(dependencias(null)).renovar('x'))).toBe('sesion_invalida');
  });

  it('un token ya rotado → revoca la familia entera y audita la reutilización', async () => {
    const deps = dependencias({ ...TOKEN, revocadoAt: pasado(), revocadoMotivo: 'rotacion' });
    expect(await codigoDe(renovador(deps).renovar('viejo'))).toBe('sesion_invalida');
    expect(deps.refreshTokens.revocarFamilia).toHaveBeenCalledWith('f1', 'reutilizacion');
    expect(deps.revocacion.revocarSesion).toHaveBeenCalledWith('f1');
    expect(deps.auditoria.registrar).toHaveBeenCalledWith(
      'sesion_reutilizacion_detectada',
      expect.objectContaining({ usuarioId: 'u1' }),
    );
  });

  it('un token revocado por logout → 401 sin tratarlo como robo', async () => {
    const deps = dependencias({ ...TOKEN, revocadoAt: pasado(), revocadoMotivo: 'logout' });
    expect(await codigoDe(renovador(deps).renovar('viejo'))).toBe('sesion_invalida');
    expect(deps.auditoria.registrar).not.toHaveBeenCalled();
  });

  it('vencido, familia vencida o cuenta no activa → 401 y familia revocada', async () => {
    for (const cambio of [{ expiraAt: pasado() }, { familiaExpiraAt: pasado() }]) {
      const deps = dependencias({ ...TOKEN, ...cambio });
      expect(await codigoDe(renovador(deps).renovar('viejo'))).toBe('sesion_invalida');
      expect(deps.refreshTokens.revocarFamilia).toHaveBeenCalled();
    }
    const deps = dependencias();
    deps.usuarios.buscarPorId.mockResolvedValue({ id: 'u1', estado: 'suspendida' });
    expect(await codigoDe(renovador(deps).renovar('viejo'))).toBe('sesion_invalida');
    expect(deps.refreshTokens.revocarFamilia).toHaveBeenCalledWith('f1', 'suspension');
  });

  it('si otra petición ganó la rotación → reutilización', async () => {
    const deps = dependencias();
    deps.refreshTokens.rotar.mockResolvedValue({ resultado: 'reutilizado' });
    expect(await codigoDe(renovador(deps).renovar('viejo'))).toBe('sesion_invalida');
    expect(deps.refreshTokens.revocarFamilia).toHaveBeenCalledWith('f1', 'reutilizacion');
  });
});

describe('CerrarSesionService', () => {
  const ACTOR = { sub: 'u1', uid: 'unsch', rol: 'postulante', sid: 'f1', scope: 'app' } as const;

  it('revoca el sid en Redis y la familia en la BD, y audita', async () => {
    const deps = dependencias();
    const servicio = new CerrarSesionService(
      deps.refreshTokens as unknown as RefreshTokensRepository,
      deps.revocacion as unknown as RevocacionStore,
      deps.auditoria as unknown as AuditoriaService,
    );
    await servicio.cerrar(ACTOR);
    expect(deps.revocacion.revocarSesion).toHaveBeenCalledWith('f1');
    expect(deps.refreshTokens.revocarFamilia).toHaveBeenCalledWith('f1', 'logout');
    expect(deps.auditoria.registrar).toHaveBeenCalledWith('logout', expect.anything());
  });

  it('es idempotente: si ya no quedaba nada vigente, no falla ni repite la auditoría', async () => {
    const deps = dependencias();
    deps.refreshTokens.revocarFamilia.mockResolvedValue(0);
    const servicio = new CerrarSesionService(
      deps.refreshTokens as unknown as RefreshTokensRepository,
      deps.revocacion as unknown as RevocacionStore,
      deps.auditoria as unknown as AuditoriaService,
    );
    await expect(servicio.cerrar(ACTOR)).resolves.toBeUndefined();
    expect(deps.auditoria.registrar).not.toHaveBeenCalled();
  });
});

describe('CambiarPasswordService', () => {
  const ACTOR = { sub: 'u1', uid: 'unsch', rol: 'estudiante', sid: 'f1', scope: 'app' } as const;
  const config = validarConfiguracion({
    DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
    REDIS_URL: 'redis://localhost:6379',
    JWT_SECRET: 's'.repeat(40),
    BCRYPT_COST: '4',
  });

  function crear() {
    const deps = dependencias();
    const tx = { tx: true };
    const prisma = { $transaction: jest.fn((fn: (t: unknown) => unknown) => fn(tx)) };
    const servicio = new CambiarPasswordService(
      prisma as unknown as PrismaService,
      config,
      deps.usuarios as unknown as UsuariosRepository,
      deps.refreshTokens as unknown as RefreshTokensRepository,
      deps.revocacion as unknown as RevocacionStore,
      deps.auditoria as unknown as AuditoriaService,
    );
    return { servicio, deps, tx };
  }

  it('contraseña actual incorrecta → 422', async () => {
    const { servicio } = crear();
    expect(await codigoDe(servicio.cambiar(ACTOR, { actual: 'mala1234', nueva: 'otra1234' }))).toBe(
      'password_actual_incorrecta',
    );
  });

  it('nueva igual a la actual o fuera de la política → 422', async () => {
    const { servicio } = crear();
    expect(
      await codigoDe(servicio.cambiar(ACTOR, { actual: 'clave1234', nueva: 'clave1234' })),
    ).toBe('password_igual_a_actual');
    expect(
      await codigoDe(servicio.cambiar(ACTOR, { actual: 'clave1234', nueva: 'solotexto' })),
    ).toBe('validacion');
  });

  it('correcta: actualiza el hash, revoca las demás sesiones (no la actual) y audita', async () => {
    const { servicio, deps, tx } = crear();
    await servicio.cambiar(ACTOR, { actual: 'clave1234', nueva: 'nuevaClave2026' });
    const [, id, hash] = deps.usuarios.actualizarPassword.mock.calls[0] as [
      unknown,
      string,
      string,
    ];
    expect(id).toBe('u1');
    expect(await bcrypt.compare('nuevaClave2026', hash)).toBe(true);
    expect(deps.refreshTokens.revocarTodasDelUsuario).toHaveBeenCalledWith(
      'u1',
      'cambio_password',
      'f1',
      tx,
    );
    expect(deps.revocacion.revocarSesiones).toHaveBeenCalledWith(['f2', 'f3']);
    expect(deps.auditoria.registrar).toHaveBeenCalledWith(
      'cambio_password',
      expect.objectContaining({ cambios: { sesionesRevocadas: 2 } }),
      tx,
    );
  });

  it('sin usuario utilizable → 401', async () => {
    const { servicio, deps } = crear();
    deps.usuarios.buscarPorId.mockResolvedValue(null);
    expect(await codigoDe(servicio.cambiar(ACTOR, { actual: 'a', nueva: 'b' }))).toBe(
      'sesion_invalida',
    );
  });
});
