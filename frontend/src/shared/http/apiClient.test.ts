import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { obtenerOpcionesCarreras } from '../../features/catalogo/api';
import { obtenerVigentes } from '../../features/legal/api';
import { api, BASE_API, escuchar, RUTA_REFRESH } from './apiClient';
import { ErrorApi } from './problema';
import type { SesionDto } from './tipos';
import * as token from './token';

const TOKEN_VENCIDO = 'token-vencido';
const TOKEN_NUEVO = 'token-nuevo';

const SESION: SesionDto = {
  accessToken: TOKEN_NUEVO,
  expiraEn: 900,
  usuario: {
    id: 'u1',
    email: 'ana@correo.com',
    rol: 'postulante',
    universidad: { id: 'un1', slug: 'unsch', nombre: 'UNSCH' },
    nombres: null,
    debeCambiarPassword: false,
    requiereTutor: false,
    documentosPendientes: [],
    perfil: { porcentaje: 0, faltantes: [] },
    eliminacion: null,
  },
};

function json(cuerpo: unknown, status = 200, tipo = 'application/json'): Response {
  return new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': tipo } });
}

function problema(status: number, code: string): Response {
  return json(
    { type: `/problemas/${code}`, title: code, status, code, requestId: 'r1' },
    status,
    'application/problem+json',
  );
}

/** Respuesta con un pequeño retraso, para que las peticiones se crucen de verdad. */
function despues<T>(valor: T, ms = 5): Promise<T> {
  return new Promise((resolver) => setTimeout(() => resolver(valor), ms));
}

const llamadasA = (fetchMock: ReturnType<typeof vi.fn>, ruta: string) =>
  fetchMock.mock.calls.filter(([url]) => url === `${BASE_API}${ruta}`);

const autorizacion = (llamada: unknown[]) =>
  ((llamada[1] as RequestInit).headers as Record<string, string>).Authorization;

describe('apiClient', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    token.guardar(TOKEN_VENCIDO);
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    token.limpiar();
  });

  it('envía credentials: include y el access token', async () => {
    fetchMock.mockResolvedValue(json({ ok: true }));
    await api('/perfil');
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${BASE_API}/perfil`);
    expect(init.credentials).toBe('include');
    expect((init.headers as Record<string, string>).Authorization).toBe(`Bearer ${TOKEN_VENCIDO}`);
  });

  it('tres peticiones concurrentes con el token vencido provocan un solo refresh y las tres se reintentan', async () => {
    const renovadas: SesionDto[] = [];
    const desuscribir = escuchar('sesion-renovada', (s) => renovadas.push(s));

    fetchMock.mockImplementation((url: string, init: RequestInit) => {
      if (url.endsWith(RUTA_REFRESH)) return despues(json(SESION), 20);
      const auth = (init.headers as Record<string, string>).Authorization;
      return despues(
        auth === `Bearer ${TOKEN_NUEVO}` ? json({ ruta: url }) : problema(401, 'token_expirado'),
      );
    });

    const resultados = await Promise.all([
      api('/perfil'),
      api('/auth/sesion'),
      api('/carreras/opciones'),
    ]);
    desuscribir();

    expect(llamadasA(fetchMock, RUTA_REFRESH)).toHaveLength(1);
    for (const ruta of ['/perfil', '/auth/sesion', '/carreras/opciones']) {
      const llamadas = llamadasA(fetchMock, ruta);
      expect(llamadas).toHaveLength(2);
      expect(autorizacion(llamadas[1])).toBe(`Bearer ${TOKEN_NUEVO}`);
    }
    expect(resultados).toHaveLength(3);
    expect(token.obtener()).toBe(TOKEN_NUEVO);
    expect(renovadas).toEqual([SESION]);
  });

  it('si el refresh falla, emite sesion-terminada una sola vez y no hay bucle', async () => {
    const terminada = vi.fn();
    const desuscribir = escuchar('sesion-terminada', terminada);

    fetchMock.mockImplementation((url: string) =>
      despues(
        url.endsWith(RUTA_REFRESH)
          ? problema(401, 'sesion_invalida')
          : problema(401, 'token_expirado'),
      ),
    );

    const resultados = await Promise.allSettled([
      api('/perfil'),
      api('/auth/sesion'),
      api('/cuenta'),
    ]);
    desuscribir();

    expect(terminada).toHaveBeenCalledTimes(1);
    expect(llamadasA(fetchMock, RUTA_REFRESH)).toHaveLength(1);
    // Cada petición se intentó una sola vez: sin refresh exitoso no se reintenta.
    expect(fetchMock).toHaveBeenCalledTimes(4);
    for (const resultado of resultados) {
      expect(resultado.status).toBe('rejected');
      expect((resultado as PromiseRejectedResult).reason).toMatchObject({
        code: 'token_expirado',
        status: 401,
      });
    }
    expect(token.obtener()).toBeNull();
  });

  it('si el reintento vuelve a dar 401, no renueva otra vez', async () => {
    fetchMock.mockImplementation((url: string) =>
      Promise.resolve(url.endsWith(RUTA_REFRESH) ? json(SESION) : problema(401, 'token_expirado')),
    );
    await expect(api('/perfil')).rejects.toMatchObject({ code: 'token_expirado' });
    expect(llamadasA(fetchMock, RUTA_REFRESH)).toHaveLength(1);
    expect(llamadasA(fetchMock, '/perfil')).toHaveLength(2);
  });

  it('un 401 que no es token_expirado no intenta renovar', async () => {
    fetchMock.mockResolvedValue(problema(401, 'sesion_invalida'));
    await expect(api('/perfil')).rejects.toMatchObject({ code: 'sesion_invalida' });
    expect(llamadasA(fetchMock, RUTA_REFRESH)).toHaveLength(0);
  });

  it('convierte Problem Details en ErrorApi con errores por campo y Retry-After', async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          status: 422,
          code: 'validacion',
          detail: 'Revisa',
          errors: [{ campo: 'email', mensaje: 'Mal' }],
        }),
        { status: 422, headers: { 'Retry-After': '30' } },
      ),
    );
    const error = await api('/auth/registro', { metodo: 'POST', cuerpo: {} }).catch(
      (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(ErrorApi);
    expect(error).toMatchObject({ code: 'validacion', status: 422, retryAfter: 30 });
    expect((error as ErrorApi).errorDe('email')).toBe('Mal');
  });

  it('un fallo de red se convierte en ErrorApi transitorio con status 0', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    const error = await api('/perfil').catch((e: unknown) => e);
    expect(error).toMatchObject({ code: 'red', status: 0, esTransitorio: true });
  });

  it('las rutas públicas no envían el token', async () => {
    fetchMock.mockResolvedValue(json({}));
    await api('/carreras/opciones', { autenticar: false });
    expect(autorizacion(fetchMock.mock.calls[0])).toBeUndefined();
  });

  // F02, T052: con `Authorization`, el borde no usa su caché (contracts/borde-cloudflare.md §6).
  describe('con sesión iniciada', () => {
    it.each([
      [
        'el catálogo',
        '/carreras/opciones',
        obtenerOpcionesCarreras,
        { items: [], pagina: 1, tamano: 100, total: 0 },
      ],
      ['los documentos legales', '/documentos-legales/vigentes', obtenerVigentes, {}],
    ])('%s se piden sin Authorization', async (_titulo, ruta, pedir, cuerpo) => {
      fetchMock.mockResolvedValue(json(cuerpo));
      await pedir();
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(fetchMock.mock.calls[0][0]).toContain(ruta);
      expect(autorizacion(fetchMock.mock.calls[0])).toBeUndefined();
    });

    it.each(['/auth/sesion', '/perfil'])('%s sí lleva Authorization', async (ruta) => {
      fetchMock.mockResolvedValue(json({}));
      await api(ruta);
      expect(autorizacion(fetchMock.mock.calls[0])).toBe(`Bearer ${TOKEN_VENCIDO}`);
    });
  });

  it('204 devuelve undefined', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    await expect(api('/auth/logout', { metodo: 'POST' })).resolves.toBeUndefined();
  });
});
