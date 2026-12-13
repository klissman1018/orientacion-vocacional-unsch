import { JwtService } from '@nestjs/jwt';
import { validarConfiguracion } from '../../../shared/config/configuracion';
import { ProblemaException } from '../../../shared/errores/problema.exception';
import type { ConsentimientosRepository } from '../infrastructure/consentimientos.repository';
import type { RefreshTokensRepository } from '../infrastructure/refresh-tokens.repository';
import type { UsuariosRepository } from '../infrastructure/usuarios.repository';
import type { DocumentosLegalesService } from './documentos-legales.service';
import { SesionService } from './sesion.service';
import { TokensService } from './tokens.service';

const config = validarConfiguracion({
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  REDIS_URL: 'redis://localhost:6379',
  JWT_SECRET: 's'.repeat(40),
});
const jwt = new JwtService({ secret: config.JWT_SECRET });

function usuario(cambios: Record<string, unknown> = {}) {
  return {
    id: 'usr-1',
    universidadId: 'uni-1',
    email: 'ana@correo.com',
    rol: 'postulante',
    estado: 'activa',
    debeCambiarPassword: false,
    anonimizarDesde: null,
    universidad: { id: 'uni-1', slug: 'unsch', nombre: 'UNSCH' },
    perfil: {
      nombres: 'Ana',
      apellidos: null,
      colegioProcedencia: null,
      carreraId: null,
      ciclo: null,
      preferencias: {},
    },
    ...cambios,
  };
}

function crear(datosUsuario = usuario()) {
  const deps = {
    usuarios: { buscarPorId: jest.fn().mockResolvedValue(datosUsuario) },
    consentimientos: {
      ultimasAceptadas: jest.fn().mockResolvedValue({ terminos: 1, privacidad: 1 }),
    },
    documentos: {
      versionesVigentes: jest.fn().mockResolvedValue([
        { tipo: 'terminos', version: 1 },
        { tipo: 'privacidad', version: 1 },
      ]),
    },
    refreshTokens: { crearFamilia: jest.fn().mockResolvedValue({ familiaId: 'fam-1' }) },
  };
  const servicio = new SesionService(
    deps.usuarios as unknown as UsuariosRepository,
    deps.consentimientos as unknown as ConsentimientosRepository,
    deps.documentos as unknown as DocumentosLegalesService,
    new TokensService(jwt, config),
    deps.refreshTokens as unknown as RefreshTokensRepository,
  );
  return { servicio, deps };
}

describe('SesionService', () => {
  it('abrirSesion crea la familia y devuelve la sesión, el refresh token y el sid', async () => {
    const { servicio, deps } = crear();
    const abierta = await servicio.abrirSesion('usr-1', 'Mozilla');

    expect(deps.refreshTokens.crearFamilia).toHaveBeenCalledWith(
      expect.objectContaining({
        usuarioId: 'usr-1',
        userAgent: 'Mozilla',
        tokenHash: expect.stringMatching(/^[0-9a-f]{64}$/),
      }),
    );
    expect(abierta.sid).toBe('fam-1');
    expect(abierta.refreshToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const claims = jwt.decode<{ sid: string; scope: string; pend: object }>(
      abierta.sesion.accessToken,
    );
    expect(claims).toMatchObject({ sid: 'fam-1', scope: 'app', pend: { dcp: false, docs: false } });
    expect(abierta.sesion.expiraEn).toBe(900);
  });

  it('construye UsuarioSesionDto con el avance real del perfil', async () => {
    const { servicio } = crear();
    expect(await servicio.construirUsuarioSesion('usr-1')).toEqual({
      id: 'usr-1',
      email: 'ana@correo.com',
      rol: 'postulante',
      universidad: { id: 'uni-1', slug: 'unsch', nombre: 'UNSCH' },
      nombres: 'Ana',
      debeCambiarPassword: false,
      documentosPendientes: [],
      requiereTutor: false,
      perfil: { porcentaje: 25, faltantes: ['apellidos', 'colegioProcedencia', 'preferencias'] },
      eliminacion: null,
    });
  });

  it('marca los documentos pendientes en la sesión y en el token', async () => {
    const { servicio, deps } = crear();
    deps.documentos.versionesVigentes.mockResolvedValue([
      { tipo: 'terminos', version: 2 },
      { tipo: 'privacidad', version: 1 },
    ]);
    const sesion = await servicio.emitir('usr-1', 'fam-1', 'app');
    expect(sesion.usuario.documentosPendientes).toEqual([
      { tipo: 'terminos', version: 2, versionAceptada: 1 },
    ]);
    expect(jwt.decode<{ pend: { docs: boolean } }>(sesion.accessToken).pend.docs).toBe(true);
  });

  it('de 14 a 17 años con la privacidad pendiente, requiereTutor (FR-012 de F05b)', async () => {
    const anioMenor = new Date().getFullYear() - 15;
    const base = usuario();
    const { servicio, deps } = crear(
      usuario({ perfil: { ...base.perfil, anioNacimiento: anioMenor } }),
    );
    expect((await servicio.construirUsuarioSesion('usr-1')).requiereTutor).toBe(false);
    deps.documentos.versionesVigentes.mockResolvedValue([
      { tipo: 'terminos', version: 1 },
      { tipo: 'privacidad', version: 2 },
    ]);
    expect((await servicio.construirUsuarioSesion('usr-1')).requiereTutor).toBe(true);
  });

  it('orientador y administrador no tienen avance de perfil', async () => {
    const { servicio } = crear(
      usuario({ rol: 'orientador', perfil: null, debeCambiarPassword: true }),
    );
    const datos = await servicio.construirUsuarioSesion('usr-1');
    expect(datos.perfil).toBeNull();
    expect(datos.nombres).toBeNull();
    expect(datos.debeCambiarPassword).toBe(true);
  });

  it('una cuenta pendiente de eliminación expone la fecha de anonimización', async () => {
    const fecha = new Date('2026-12-05T15:00:00Z');
    const { servicio } = crear(
      usuario({ estado: 'pendiente_eliminacion', anonimizarDesde: fecha }),
    );
    expect((await servicio.construirUsuarioSesion('usr-1')).eliminacion).toEqual({
      fechaAnonimizacion: '2026-12-05T15:00:00.000Z',
    });
  });

  it.each([
    ['inexistente', null],
    ['anonimizada', usuario({ estado: 'anonimizada', email: null })],
  ])('una cuenta %s → sesion_invalida', async (_caso, datos) => {
    const { servicio } = crear(datos as ReturnType<typeof usuario>);
    await expect(servicio.construirUsuarioSesion('usr-1')).rejects.toBeInstanceOf(
      ProblemaException,
    );
  });
});
