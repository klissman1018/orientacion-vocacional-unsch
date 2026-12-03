import { type ArgumentsHost, Logger } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import { reportarError } from '../observabilidad/sentry';
import { GlobalExceptionFilter, resolverProblema } from './global-exception.filter';

jest.mock('../observabilidad/sentry', () => ({ reportarError: jest.fn() }));

const inicio = (codigo?: string) =>
  new Prisma.PrismaClientInitializationError('detalle interno', '6.19.3', codigo);
const consulta = (code: string) =>
  new Prisma.PrismaClientKnownRequestError('detalle interno', { code, clientVersion: '6.19.3' });

describe('base de datos inalcanzable', () => {
  it.each([
    ['P1001 al conectar', inicio('P1001')],
    ['P1002 al conectar', inicio('P1002')],
    ['P1001 en una consulta', consulta('P1001')],
    ['P1002 en una consulta', consulta('P1002')],
    ['P1017 (conexión cerrada)', consulta('P1017')],
  ])('%s responde 503 con Retry-After', (_caso, error) => {
    expect(resolverProblema(error)).toMatchObject({
      codigo: 'servicio_no_disponible',
      status: 503,
      retryAfter: 5,
    });
  });

  it('reconoce el error real de Prisma al conectar, que llega sin código', async () => {
    const cliente = new PrismaClient({
      datasources: { db: { url: 'postgresql://a:b@127.0.0.1:1/x' } },
      log: [],
    });
    const error: unknown = await cliente.$queryRaw`SELECT 1`.catch((e: unknown) => e);
    await cliente.$disconnect();
    expect(error).toBeInstanceOf(Prisma.PrismaClientInitializationError);
    expect(resolverProblema(error).status).toBe(503);
  });

  it.each([
    ['credenciales incorrectas', inicio('P1000')],
    ['fallo de inicio sin código', inicio()],
    ['otro error de consulta', consulta('P2010')],
    ['error cualquiera', new Error('P1001')],
  ])('%s sigue respondiendo 500', (_caso, error) => {
    expect(resolverProblema(error).status).toBe(500);
  });

  it('se sigue enviando a Sentry y no muestra el mensaje interno', () => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const res = {
      headersSent: false,
      setHeader: jest.fn().mockReturnThis(),
      status: jest.fn().mockReturnThis(),
      type: jest.fn().mockReturnThis(),
      send: jest.fn(),
    };
    const host = {
      getType: () => 'http',
      switchToHttp: () => ({
        getRequest: () => ({ id: 'r1', originalUrl: '/api/v1/perfil', url: '/api/v1/perfil' }),
        getResponse: () => res,
      }),
    } as unknown as ArgumentsHost;

    new GlobalExceptionFilter().catch(inicio('P1001'), host);

    expect(res.status).toHaveBeenCalledWith(503);
    expect(res.setHeader).toHaveBeenCalledWith('Retry-After', '5');
    expect(res.setHeader).toHaveBeenCalledWith('Cache-Control', 'no-store');
    expect(res.send.mock.calls[0][0]).not.toContain('detalle interno');
    expect(reportarError).toHaveBeenCalledTimes(1);
    jest.restoreAllMocks();
  });
});
