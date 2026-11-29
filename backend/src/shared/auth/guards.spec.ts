import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { ProblemaException } from '../errores/problema.exception';
import {
  CLAVE_PERMITIR_PENDIENTES,
  CLAVE_PERMITIR_SCOPE,
  CLAVE_PUBLICA,
  CLAVE_ROLES,
} from './decoradores';
import { EstadoCuentaGuard } from './estado-cuenta.guard';
import { JwtAuthGuard } from './jwt-auth.guard';
import { RevocacionConsulta } from './revocacion-consulta';
import { RolesGuard } from './roles.guard';
import type { ClaimsAcceso, PeticionAutenticada } from './tipos';

const SECRETO = 's'.repeat(40);
const jwt = new JwtService({ secret: SECRETO });

const CLAIMS = {
  sub: '0192f6a0-0000-7000-8000-000000000001',
  uid: '0192f6a0-0000-7000-8000-000000000002',
  rol: 'postulante',
  sid: '0192f6a0-0000-7000-8000-000000000003',
  scope: 'app',
  pend: { dcp: false, docs: false },
} as const;

class RevocacionFalsa extends RevocacionConsulta {
  revocado = false;
  falla = false;
  estaRevocado = jest.fn(async () => {
    if (this.falla) throw new Error('Connection is closed.');
    return this.revocado;
  });
}

function contexto(req: Partial<PeticionAutenticada>, metadatos: Record<string, unknown> = {}) {
  const manejador = () => undefined;
  for (const [clave, valor] of Object.entries(metadatos))
    Reflect.defineMetadata(clave, valor, manejador);
  return {
    getHandler: () => manejador,
    getClass: () => class {},
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
}

async function codigoDe(promesa: Promise<unknown> | (() => unknown)): Promise<string | undefined> {
  try {
    await (typeof promesa === 'function' ? promesa() : promesa);
    return undefined;
  } catch (error) {
    if (error instanceof ProblemaException) return error.codigo;
    throw error;
  }
}

const conBearer = (token: string): Partial<PeticionAutenticada> =>
  ({ headers: { authorization: `Bearer ${token}` } }) as Partial<PeticionAutenticada>;

describe('JwtAuthGuard', () => {
  const revocacion = new RevocacionFalsa();
  const guard = new JwtAuthGuard(new Reflector(), jwt, revocacion);

  beforeEach(() => {
    revocacion.revocado = false;
    revocacion.falla = false;
  });

  it('deja pasar las rutas @Public sin token', async () => {
    await expect(
      guard.canActivate(contexto({ headers: {} }, { [CLAVE_PUBLICA]: true })),
    ).resolves.toBe(true);
  });

  it('acepta un token válido y fija req.user', async () => {
    const req = conBearer(await jwt.signAsync(CLAIMS));
    await expect(guard.canActivate(contexto(req))).resolves.toBe(true);
    expect((req as PeticionAutenticada).user).toMatchObject(CLAIMS);
    expect(revocacion.estaRevocado).toHaveBeenCalledWith(
      CLAIMS.sid,
      CLAIMS.sub,
      expect.any(Number),
    );
  });

  it('sin token → 401 sesion_invalida', async () => {
    expect(await codigoDe(guard.canActivate(contexto({ headers: {} })))).toBe('sesion_invalida');
  });

  it('token vencido → 401 token_expirado', async () => {
    const vencido = await jwt.signAsync({ ...CLAIMS, exp: Math.floor(Date.now() / 1000) - 10 });
    expect(await codigoDe(guard.canActivate(contexto(conBearer(vencido))))).toBe('token_expirado');
  });

  it('firma de otro secreto, otro algoritmo o claims incompletos → 401 sesion_invalida', async () => {
    const otro = await new JwtService({ secret: 'x'.repeat(40) }).signAsync(CLAIMS);
    const hs512 = await jwt.signAsync(CLAIMS, { algorithm: 'HS512' });
    const sinSid = await jwt.signAsync({ ...CLAIMS, sid: undefined });
    for (const token of [otro, hs512, sinSid, 'no-es-un-jwt']) {
      expect(await codigoDe(guard.canActivate(contexto(conBearer(token))))).toBe('sesion_invalida');
    }
  });

  it('token revocado → 401 sesion_invalida', async () => {
    revocacion.revocado = true;
    const token = await jwt.signAsync(CLAIMS);
    expect(await codigoDe(guard.canActivate(contexto(conBearer(token))))).toBe('sesion_invalida');
  });

  it('Redis caído → 503 servicio_no_disponible (falla cerrado)', async () => {
    revocacion.falla = true;
    const token = await jwt.signAsync(CLAIMS);
    expect(await codigoDe(guard.canActivate(contexto(conBearer(token))))).toBe(
      'servicio_no_disponible',
    );
  });

  it('scope cancelar_eliminacion solo entra en las rutas @PermitirScope', async () => {
    const token = await jwt.signAsync({ ...CLAIMS, scope: 'cancelar_eliminacion' });
    expect(await codigoDe(guard.canActivate(contexto(conBearer(token))))).toBe('sin_permiso');
    await expect(
      guard.canActivate(
        contexto(conBearer(token), { [CLAVE_PERMITIR_SCOPE]: ['cancelar_eliminacion'] }),
      ),
    ).resolves.toBe(true);
  });
});

describe('RolesGuard', () => {
  const guard = new RolesGuard(new Reflector());
  const req = { user: { ...CLAIMS } as unknown as ClaimsAcceso };

  it('permite el rol incluido en @Roles', () => {
    expect(guard.canActivate(contexto(req, { [CLAVE_ROLES]: ['postulante', 'estudiante'] }))).toBe(
      true,
    );
  });

  it('niega con 403 sin_permiso un rol no incluido', async () => {
    expect(
      await codigoDe(() => guard.canActivate(contexto(req, { [CLAVE_ROLES]: ['administrador'] }))),
    ).toBe('sin_permiso');
  });

  it('niega por defecto una ruta sin @Roles', async () => {
    expect(await codigoDe(() => guard.canActivate(contexto(req)))).toBe('sin_permiso');
  });

  it('deja pasar las rutas @Public', () => {
    expect(guard.canActivate(contexto({}, { [CLAVE_PUBLICA]: true }))).toBe(true);
  });
});

describe('EstadoCuentaGuard', () => {
  const guard = new EstadoCuentaGuard(new Reflector());
  const con = (pend: { dcp: boolean; docs: boolean }) => ({
    user: { ...CLAIMS, pend } as unknown as ClaimsAcceso,
  });

  it('sin pendientes, deja pasar', () => {
    expect(guard.canActivate(contexto(con({ dcp: false, docs: false })))).toBe(true);
  });

  it('debe cambiar la contraseña → 403 cambio_password_requerido (tiene prioridad)', async () => {
    expect(await codigoDe(() => guard.canActivate(contexto(con({ dcp: true, docs: true }))))).toBe(
      'cambio_password_requerido',
    );
  });

  it('documentos pendientes → 403 consentimiento_requerido', async () => {
    expect(await codigoDe(() => guard.canActivate(contexto(con({ dcp: false, docs: true }))))).toBe(
      'consentimiento_requerido',
    );
  });

  it('@PermitirPendientes deja pasar aunque haya pendientes', () => {
    expect(
      guard.canActivate(
        contexto(con({ dcp: true, docs: true }), { [CLAVE_PERMITIR_PENDIENTES]: true }),
      ),
    ).toBe(true);
  });
});
