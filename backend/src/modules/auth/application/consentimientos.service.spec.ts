import type { UsuarioActualDto } from '../../../shared/auth/tipos';
import type { PrismaService } from '../../../shared/prisma/prisma.service';
import { anioActualLima } from '../domain/politica-edad';
import type { ConsentimientosRepository } from '../infrastructure/consentimientos.repository';
import type { UsuariosRepository } from '../infrastructure/usuarios.repository';
import type { AuditoriaService } from './auditoria.service';
import { ConsentimientosService } from './consentimientos.service';
import type { DocumentosLegalesService } from './documentos-legales.service';
import type { SesionService } from './sesion.service';

const USUARIO: UsuarioActualDto = {
  sub: 'usr-1',
  uid: 'uni-1',
  rol: 'postulante',
  sid: 'fam-1',
  scope: 'app',
};
const VIGENTES = {
  terminos: { id: 'doc-t2', version: 2, titulo: 'T', contenido: '#', publicadoAt: '' },
  privacidad: { id: 'doc-p1', version: 1, titulo: 'P', contenido: '#', publicadoAt: '' },
};

function crear(
  aceptadas: Record<string, number> = { terminos: 1, privacidad: 1 },
  anioNacimiento: number | null = 1990,
) {
  const tx = { tx: true };
  const deps = {
    prisma: { $transaction: jest.fn((fn: (t: unknown) => unknown) => fn(tx)) },
    documentos: { vigentes: jest.fn().mockResolvedValue(VIGENTES) },
    consentimientos: {
      ultimasAceptadas: jest.fn().mockResolvedValue(aceptadas),
      insertarVarios: jest.fn().mockResolvedValue(undefined),
    },
    auditoria: { registrar: jest.fn().mockResolvedValue(undefined) },
    sesiones: { emitir: jest.fn().mockResolvedValue({ accessToken: 'nuevo' }) },
    usuarios: { buscarPorId: jest.fn().mockResolvedValue({ perfil: { anioNacimiento } }) },
  };
  const servicio = new ConsentimientosService(
    deps.prisma as unknown as PrismaService,
    deps.documentos as unknown as DocumentosLegalesService,
    deps.consentimientos as unknown as ConsentimientosRepository,
    deps.auditoria as unknown as AuditoriaService,
    deps.sesiones as unknown as SesionService,
    deps.usuarios as unknown as UsuariosRepository,
  );
  return { servicio, deps, tx };
}

describe('ConsentimientosService.aceptar', () => {
  it('inserta solo los pendientes, audita y devuelve un token nuevo', async () => {
    const { servicio, deps, tx } = crear();
    const sesion = await servicio.aceptar(USUARIO, { terminosVersion: 2, privacidadVersion: 1 });

    expect(deps.consentimientos.insertarVarios).toHaveBeenCalledWith(
      [
        expect.objectContaining({
          tipo: 'terminos',
          documentoId: 'doc-t2',
          versionDocumento: '2',
          emailTutor: null,
        }),
      ],
      tx,
    );
    expect(deps.auditoria.registrar).toHaveBeenCalledWith(
      'consentimiento_aceptado',
      expect.objectContaining({ cambios: { documentos: [{ tipo: 'terminos', version: 2 }] } }),
      tx,
    );
    expect(deps.sesiones.emitir).toHaveBeenCalledWith('usr-1', 'fam-1', 'app');
    expect(sesion).toEqual({ accessToken: 'nuevo' });
  });

  it('sin pendientes no inserta nada, pero devuelve la sesión', async () => {
    const { servicio, deps } = crear({ terminos: 2, privacidad: 1 });
    await servicio.aceptar(USUARIO, { terminosVersion: 2, privacidadVersion: 1 });
    expect(deps.prisma.$transaction).not.toHaveBeenCalled();
    expect(deps.sesiones.emitir).toHaveBeenCalled();
  });

  it.each([
    { terminosVersion: 1, privacidadVersion: 1 },
    { terminosVersion: 2, privacidadVersion: 2 },
  ])('versiones que no son las vigentes (%j) → version_desactualizada', async (versiones) => {
    const { servicio, deps } = crear();
    await expect(servicio.aceptar(USUARIO, versiones)).rejects.toMatchObject({
      codigo: 'version_desactualizada',
    });
    expect(deps.consentimientos.insertarVarios).not.toHaveBeenCalled();
  });

  it('sin documentos vigentes → version_desactualizada', async () => {
    const { servicio, deps } = crear();
    deps.documentos.vigentes.mockResolvedValue({});
    await expect(
      servicio.aceptar(USUARIO, { terminosVersion: 1, privacidadVersion: 1 }),
    ).rejects.toMatchObject({ codigo: 'version_desactualizada' });
  });

  describe('declaración del tutor al cambiar la política de privacidad (FR-012 de F05b)', () => {
    const privacidadV2 = {
      ...VIGENTES,
      privacidad: { id: 'doc-p2', version: 2, titulo: 'P', contenido: '#', publicadoAt: '' },
    };
    const anioMenor = anioActualLima() - 15;
    const v2 = { terminosVersion: 2, privacidadVersion: 2 };

    it('un menor sin la declaración → tutor_requerido y no inserta nada', async () => {
      const { servicio, deps } = crear({ terminos: 2, privacidad: 1 }, anioMenor);
      deps.documentos.vigentes.mockResolvedValue(privacidadV2);
      await expect(servicio.aceptar(USUARIO, v2)).rejects.toMatchObject({
        codigo: 'tutor_requerido',
      });
      await expect(
        servicio.aceptar(USUARIO, { ...v2, declaracionTutor: false }),
      ).rejects.toMatchObject({ codigo: 'tutor_requerido' });
      expect(deps.consentimientos.insertarVarios).not.toHaveBeenCalled();
    });

    it('un menor con la declaración → privacidad v2 y consentimiento del tutor v2', async () => {
      const { servicio, deps, tx } = crear({ terminos: 2, privacidad: 1 }, anioMenor);
      deps.documentos.vigentes.mockResolvedValue(privacidadV2);
      await servicio.aceptar(USUARIO, { ...v2, declaracionTutor: true });
      expect(deps.consentimientos.insertarVarios).toHaveBeenCalledWith(
        [
          expect.objectContaining({
            tipo: 'privacidad',
            documentoId: 'doc-p2',
            versionDocumento: '2',
          }),
          expect.objectContaining({ tipo: 'tutor', documentoId: null, versionDocumento: '2' }),
        ],
        tx,
      );
      expect(deps.auditoria.registrar).toHaveBeenCalledWith(
        'consentimiento_aceptado',
        expect.objectContaining({
          cambios: { documentos: [{ tipo: 'privacidad', version: 2 }], declaracionTutor: true },
        }),
        tx,
      );
    });

    it('un adulto no necesita la declaración', async () => {
      const { servicio, deps, tx } = crear({ terminos: 2, privacidad: 1 }, 1990);
      deps.documentos.vigentes.mockResolvedValue(privacidadV2);
      await servicio.aceptar(USUARIO, v2);
      expect(deps.consentimientos.insertarVarios).toHaveBeenCalledWith(
        [expect.objectContaining({ tipo: 'privacidad' })],
        tx,
      );
    });

    it('un menor que solo acepta términos nuevos no la necesita', async () => {
      const { servicio, deps } = crear({ terminos: 1, privacidad: 1 }, anioMenor);
      await servicio.aceptar(USUARIO, { terminosVersion: 2, privacidadVersion: 1 });
      expect(deps.consentimientos.insertarVarios).toHaveBeenCalledTimes(1);
    });
  });
});
