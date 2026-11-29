import { Controller, Get, type INestApplication, RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { DiscoveryService, MetadataScanner, Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { PREFIJO_API } from '../src/configurar-app';
import { CLAVE_PUBLICA, CLAVE_ROLES, Roles } from '../src/shared/auth/decoradores';
import type { Rol } from '../src/shared/auth/tipos';
import { type AppDePrueba, crearApp } from './utils/crear-app';
import { iniciarSesionComo } from './utils/fabricas';
import { limpiar } from './utils/limpiar';
import { MATRIZ_ESPERADA, ROLES_TODOS, RUTAS_SIN_PREFIJO } from './utils/matriz-roles';

const ORIGEN = 'http://localhost:5173';
const ID_FALSO = '0192f6a0-0000-7000-8000-0000000000ff';

/**
 * Controlador que solo existe en esta prueba: hoy todas las rutas privadas admiten los cuatro
 * roles, así que estas sondas comprueban también la rama "rol no listado → 403".
 */
@Controller('sonda-rbac')
class SondaRbacController {
  @Get('admin')
  @Roles('administrador')
  admin(): string {
    return 'ok';
  }

  @Get('personal')
  @Roles('orientador', 'administrador')
  personal(): string {
    return 'ok';
  }

  @Get('usuario')
  @Roles('postulante', 'estudiante')
  usuario(): string {
    return 'ok';
  }
}

interface RutaDescubierta {
  /** `GET /api/v1/auth/sesion`. */
  clave: string;
  metodo: string;
  ruta: string;
  publica: boolean;
  roles: Rol[];
  esSonda: boolean;
}

const unir = (...partes: (string | undefined)[]) =>
  `/${partes
    .flatMap((p) => (p ?? '').split('/'))
    .filter(Boolean)
    .join('/')}`;

/** Todas las rutas registradas con sus metadatos `@Public` y `@Roles`, vía `DiscoveryService`. */
function descubrirRutas(app: INestApplication): RutaDescubierta[] {
  const discovery = app.get(DiscoveryService);
  const reflector = app.get(Reflector);
  const scanner = new MetadataScanner();
  const rutas: RutaDescubierta[] = [];

  for (const { instance, metatype } of discovery.getControllers()) {
    if (!instance || !metatype) continue;
    const prototipo = Object.getPrototypeOf(instance) as Record<string, unknown>;
    const base = Reflect.getMetadata(PATH_METADATA, metatype) as string | undefined;

    for (const nombre of scanner.getAllMethodNames(prototipo)) {
      const metodo = prototipo[nombre];
      if (typeof metodo !== 'function') continue;
      const camino = Reflect.getMetadata(PATH_METADATA, metodo) as string | undefined;
      if (camino === undefined) continue;
      const verbo = RequestMethod[Reflect.getMetadata(METHOD_METADATA, metodo) as number];

      const sinPrefijo = unir(base, camino);
      const ruta = RUTAS_SIN_PREFIJO.includes(sinPrefijo)
        ? sinPrefijo
        : unir(PREFIJO_API, sinPrefijo);
      const destinos = [metodo, metatype];
      rutas.push({
        clave: `${verbo} ${ruta}`,
        metodo: verbo,
        ruta,
        publica: reflector.getAllAndOverride<boolean>(CLAVE_PUBLICA, destinos) === true,
        roles: reflector.getAllAndOverride<Rol[]>(CLAVE_ROLES, destinos) ?? [],
        esSonda: metatype === SondaRbacController,
      });
    }
  }
  return rutas;
}

describe('Acceso por rol: matriz de rutas × roles (integración, SC-004)', () => {
  let prueba: AppDePrueba;
  let rutas: RutaDescubierta[];

  beforeAll(async () => {
    prueba = await crearApp({ controladores: [SondaRbacController] });
    rutas = descubrirRutas(prueba.app);
  });

  beforeEach(async () => {
    await limpiar(prueba.prisma, prueba.redis);
  });

  afterAll(async () => {
    await prueba.cerrar();
  });

  /** Petición a una ruta descubierta, con los `:parámetros` reemplazados por un UUID. */
  function llamar(ruta: RutaDescubierta, accessToken?: string) {
    const url = ruta.ruta.replace(/:[A-Za-z]+/g, ID_FALSO);
    const agente = request(prueba.servidor);
    const metodo = ruta.metodo.toLowerCase() as 'get' | 'post' | 'put' | 'patch' | 'delete';
    let peticion = agente[metodo](url).set('Origin', ORIGEN);
    if (accessToken) peticion = peticion.set('Authorization', `Bearer ${accessToken}`);
    return metodo === 'get' || metodo === 'delete' ? peticion : peticion.send({});
  }

  describe('matriz de roles', () => {
    it('descubre rutas y cada ruta real tiene exactamente los @Roles del contrato', () => {
      const reales = rutas.filter((r) => !r.esSonda);
      expect(reales.length).toBeGreaterThan(0);

      const descubiertas = Object.fromEntries(
        reales.map((r) => [r.clave, r.publica ? 'publica' : [...r.roles].sort()]),
      );
      const esperadas = Object.fromEntries(
        Object.entries(MATRIZ_ESPERADA).map(([clave, acceso]) => [
          clave,
          acceso === 'publica' ? 'publica' : [...acceso].sort(),
        ]),
      );
      // Una ruta nueva sin fila en la matriz (o con otros roles) hace fallar esta prueba.
      expect(descubiertas).toEqual(esperadas);
    });

    it('cada ruta privada × los 4 roles: sin token 401, rol no listado 403, rol listado pasa', async () => {
      const privadas = rutas.filter((r) => !r.publica);
      let combinaciones = 0;
      let noAutorizados = 0;
      let rechazados = 0;
      const fallos: string[] = [];

      for (const ruta of privadas) {
        // Sin token.
        combinaciones += 1;
        noAutorizados += 1;
        const anonimo = await llamar(ruta);
        if (anonimo.status === 401) rechazados += 1;
        else fallos.push(`${ruta.clave} sin token → ${anonimo.status}`);

        for (const rol of ROLES_TODOS) {
          combinaciones += 1;
          // Una sesión nueva por combinación: algunas rutas (logout) la revocan.
          const sesion = await iniciarSesionComo(prueba.app, rol);
          const res = await llamar(ruta, sesion.accessToken);
          if (ruta.roles.includes(rol)) {
            if (res.status === 401 || res.status === 403) {
              fallos.push(`${ruta.clave} como ${rol} (listado) → ${res.status}`);
            }
          } else {
            noAutorizados += 1;
            if (res.status === 403 && res.body.code === 'sin_permiso') rechazados += 1;
            else fallos.push(`${ruta.clave} como ${rol} (no listado) → ${res.status}`);
          }
        }
      }

      const reales = privadas.filter((r) => !r.esSonda).length;
      // Resumen para el reporte (SC-004); `process.stdout` porque el lint solo admite warn y error.
      process.stdout.write(
        `Matriz RBAC: ${rutas.length} rutas descubiertas (${reales} privadas reales + ` +
          `${privadas.length - reales} sondas, ${rutas.filter((r) => r.publica).length} públicas); ` +
          `${combinaciones} combinaciones; ${rechazados}/${noAutorizados} accesos no autorizados ` +
          `rechazados (${((rechazados / noAutorizados) * 100).toFixed(0)} %).
`,
      );
      expect(fallos).toEqual([]);
      expect(rechazados).toBe(noAutorizados);
      expect(noAutorizados).toBeGreaterThan(privadas.length);
    }, 120_000);
  });

  describe('aislamiento', () => {
    it('ninguna ruta bajo /perfil o /cuenta acepta un parámetro :id', () => {
      const conParametro = rutas
        .filter((r) => /\/api\/v1\/(perfil|cuenta)(\/|$)/.test(r.ruta))
        .filter((r) => r.ruta.includes(':'));
      expect(conParametro).toEqual([]);
    });

    it('un token firmado con otra clave → 401 en todas las rutas privadas', async () => {
      const sesion = await iniciarSesionComo(prueba.app, 'administrador');
      const claims = prueba.app.get(JwtService).decode<Record<string, unknown>>(sesion.accessToken);
      const { iat: _iat, exp: _exp, ...resto } = claims;
      const falsificado = await new JwtService({
        secret: 'otra-clave-que-no-es-la-del-servidor-0123',
      }).signAsync(resto, { expiresIn: 900 });

      for (const ruta of rutas.filter((r) => !r.publica)) {
        const res = await llamar(ruta, falsificado);
        expect({ ruta: ruta.clave, status: res.status }).toEqual({
          ruta: ruta.clave,
          status: 401,
        });
      }
    });

    it('un token sin firma (alg none) → 401', async () => {
      const sesion = await iniciarSesionComo(prueba.app, 'administrador');
      const [cabecera, cuerpo] = sesion.accessToken.split('.');
      const sinFirma = [
        Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url'),
        cuerpo,
        '',
      ].join('.');
      expect(cabecera).toBeDefined();
      await request(prueba.servidor)
        .get('/api/v1/sonda-rbac/admin')
        .set('Authorization', `Bearer ${sinFirma}`)
        .expect(401);
    });
  });
});
