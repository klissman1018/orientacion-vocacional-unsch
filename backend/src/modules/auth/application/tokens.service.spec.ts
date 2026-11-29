import { JwtService } from '@nestjs/jwt';
import { validarConfiguracion } from '../../../shared/config/configuracion';
import type { ClaimsAcceso } from '../../../shared/auth/tipos';
import { type DatosAcceso, TokensService } from './tokens.service';

const config = validarConfiguracion({
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  REDIS_URL: 'redis://localhost:6379',
  JWT_SECRET: 's'.repeat(40),
});

const DATOS: DatosAcceso = {
  usuarioId: '0192f6a0-0000-7000-8000-000000000001',
  universidadId: '0192f6a0-0000-7000-8000-000000000002',
  rol: 'postulante',
  sid: '0192f6a0-0000-7000-8000-000000000003',
  scope: 'app',
  debeCambiarPassword: false,
  documentosPendientes: 0,
};

describe('TokensService', () => {
  const jwt = new JwtService({ secret: config.JWT_SECRET });
  const servicio = new TokensService(jwt, config);

  it('firma un access token HS256 con los claims y el TTL configurados', async () => {
    const { accessToken, expiraEn } = await servicio.firmarAcceso(DATOS);
    const claims = await jwt.verifyAsync<ClaimsAcceso>(accessToken, { algorithms: ['HS256'] });

    expect(expiraEn).toBe(900);
    expect(claims).toMatchObject({
      sub: DATOS.usuarioId,
      uid: DATOS.universidadId,
      rol: 'postulante',
      sid: DATOS.sid,
      scope: 'app',
      pend: { dcp: false, docs: false },
    });
    expect(claims.exp - claims.iat).toBe(900);
    expect(
      JSON.parse(Buffer.from(accessToken.split('.')[0], 'base64url').toString()),
    ).toMatchObject({
      alg: 'HS256',
    });
  });

  it('marca los pendientes en `pend`', async () => {
    const { accessToken } = await servicio.firmarAcceso({
      ...DATOS,
      debeCambiarPassword: true,
      documentosPendientes: 2,
    });
    const claims = await jwt.verifyAsync<ClaimsAcceso>(accessToken);
    expect(claims.pend).toEqual({ dcp: true, docs: true });
  });

  it('genera refresh tokens opacos de 32 bytes en base64url, distintos cada vez', () => {
    const a = servicio.generarRefresh();
    const b = servicio.generarRefresh();
    expect(a.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(Buffer.from(a.token, 'base64url')).toHaveLength(32);
    expect(a.token).not.toBe(b.token);
  });

  it('guarda solo el SHA-256 en hexadecimal, determinista', () => {
    const { token, hash } = servicio.generarRefresh();
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(servicio.hashRefresh(token)).toBe(hash);
    expect(hash).not.toContain(token);
  });

  it('calcula los vencimientos del refresh (7 días) y de la familia (30 días)', () => {
    const ahora = new Date('2026-11-28T12:00:00Z');
    expect(servicio.expiracionRefresh(ahora).toISOString()).toBe('2026-12-05T12:00:00.000Z');
    expect(servicio.expiracionFamilia(ahora).toISOString()).toBe('2026-12-28T12:00:00.000Z');
  });
});
