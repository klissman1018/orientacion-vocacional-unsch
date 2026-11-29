import { ejecutarConContexto } from '../../../shared/tenant/contexto-peticion';
import type { AuditoriaRepository, FilaAuditoria } from '../infrastructure/auditoria.repository';
import { AuditoriaService, DatoPersonalEnAuditoriaError } from './auditoria.service';

const UNIVERSIDAD = '0192f6a0-0000-7000-8000-00000000000a';
const ACTOR = '0192f6a0-0000-7000-8000-00000000000b';
const AFECTADO = '0192f6a0-0000-7000-8000-00000000000c';

function crearServicio() {
  const insertar = jest.fn<Promise<void>, [FilaAuditoria, unknown?]>().mockResolvedValue();
  const servicio = new AuditoriaService({ insertar } as unknown as AuditoriaRepository);
  return { servicio, insertar };
}

const CONTEXTO = {
  universidadId: UNIVERSIDAD,
  usuarioId: ACTOR,
  ip: '::ffff:192.168.1.20',
  requestId: 'req-12345678',
};

describe('AuditoriaService', () => {
  it('toma la universidad, el actor, la IP y el requestId del contexto', async () => {
    const { servicio, insertar } = crearServicio();

    await ejecutarConContexto({ ...CONTEXTO }, () =>
      servicio.registrar('cambio_rol', {
        entidad: 'usuario',
        entidadId: AFECTADO,
        cambios: { rolAnterior: 'postulante', rolNuevo: 'estudiante' },
      }),
    );

    expect(insertar).toHaveBeenCalledWith(
      {
        accion: 'cambio_rol',
        universidadId: UNIVERSIDAD,
        usuarioId: ACTOR,
        entidad: 'usuario',
        entidadId: AFECTADO,
        cambios: { rolAnterior: 'postulante', rolNuevo: 'estudiante' },
        ip: '192.168.1.20',
        requestId: 'req-12345678',
      },
      undefined,
    );
  });

  it('permite un actor nulo explícito (login fallido con un correo desconocido)', async () => {
    const { servicio, insertar } = crearServicio();
    await ejecutarConContexto({ ...CONTEXTO }, () =>
      servicio.registrar('login_fallido', { usuarioId: null }),
    );
    expect(insertar.mock.calls[0][0].usuarioId).toBeNull();
  });

  it('fuera de una petición deja los datos del contexto en null y pasa la transacción', async () => {
    const { servicio, insertar } = crearServicio();
    const tx = { auditoria: {} };
    await servicio.registrar('cuenta_anonimizada', { usuarioId: ACTOR }, tx as never);
    expect(insertar).toHaveBeenCalledWith(
      expect.objectContaining({ universidadId: null, ip: null, requestId: null, cambios: {} }),
      tx,
    );
  });

  it('descarta una IP inválida', async () => {
    const { servicio, insertar } = crearServicio();
    await ejecutarConContexto({ ip: 'no-es-una-ip' }, () => servicio.registrar('logout'));
    expect(insertar.mock.calls[0][0].ip).toBeNull();
  });

  it.each([
    [{ email: 'ana@correo.com' }, 'email'],
    [{ password: 'clave1234' }, 'password'],
    [{ nombres: 'Ana' }, 'nombres'],
    [{ antes: { Email: 'x@y.com' } }, 'Email'],
    [{ lista: [{ passwordTemporal: 'Temporal1' }] }, 'passwordTemporal'],
  ])('rechaza datos personales en cambios: %j', async (cambios, clave) => {
    const { servicio, insertar } = crearServicio();
    await expect(servicio.registrar('cambio_rol', { cambios })).rejects.toThrow(
      new DatoPersonalEnAuditoriaError(clave),
    );
    expect(insertar).not.toHaveBeenCalled();
  });

  it('permite emailHash (alerta de intentos masivos)', async () => {
    const { servicio, insertar } = crearServicio();
    await servicio.registrar('alerta_intentos_masivos', {
      usuarioId: null,
      cambios: { emailHash: 'ab12', fallosUltimaHora: 51 },
    });
    expect(insertar).toHaveBeenCalledTimes(1);
  });
});
