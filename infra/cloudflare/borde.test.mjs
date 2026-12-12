// Pruebas de borde.mjs con la API de Cloudflare simulada en memoria (node --test, sin red).
// Contrato: specs/002-infra-despliegue/contracts/borde-cloudflare.md.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import {
  aplicar,
  borrarReglaCarga,
  cargarConfiguracion,
  crearContexto,
  crearReglaCarga,
  ejecutar,
  reglaCarga,
  verificar,
} from './borde.mjs';

const TOKEN = 'token-cloudflare-de-pruebas-0123456789';
const SECRETO_PROD = 'p'.repeat(40);
const SECRETO_STAGING = 's'.repeat(40);
const ENV = {
  CLOUDFLARE_BORDE_TOKEN: TOKEN,
  ORIGEN_BORDE_PROD: SECRETO_PROD,
  ORIGEN_BORDE_STAGING: SECRETO_STAGING,
};

/** Configuración mínima con todas las piezas: ajustes, DNS, redirección y transformación secreta. */
const PLANTILLA = {
  zona: 'impulsov.com',
  ajustes: {
    ssl: 'strict',
    min_tls_version: '1.2',
    security_header: {
      strict_transport_security: {
        enabled: true,
        max_age: 31536000,
        include_subdomains: true,
        preload: false,
        nosniff: true,
      },
    },
  },
  dns: [
    { nombre: 'www.impulsov.com', tipo: 'AAAA', contenido: '100::', proxied: true },
    { nombre: 'api.impulsov.com', tipo: 'CNAME', contenido: 'abc.up.railway.app', proxied: true },
  ],
  rulesets: {
    http_request_dynamic_redirect: [
      {
        ref: 'www-a-raiz',
        description: 'www → raíz',
        expression: 'http.host eq "www.impulsov.com"',
        action: 'redirect',
        action_parameters: {
          from_value: {
            status_code: 301,
            target_url: { expression: 'concat("https://impulsov.com", http.request.uri.path)' },
            preserve_query_string: true,
          },
        },
      },
    ],
    http_request_late_transform: [
      {
        ref: 'origen-prod',
        description: 'Cabecera de origen hacia la API de producción',
        expression: 'http.host eq "api.impulsov.com"',
        action: 'rewrite',
        action_parameters: {
          headers: { 'X-Origen-Borde': { operation: 'set', value: '${ORIGEN_BORDE_PROD}' } },
        },
      },
      {
        ref: 'origen-staging',
        description: 'Cabecera de origen hacia la API de staging',
        expression: 'http.host eq "api-staging.impulsov.com"',
        action: 'rewrite',
        action_parameters: {
          headers: { 'X-Origen-Borde': { operation: 'set', value: '${ORIGEN_BORDE_STAGING}' } },
        },
      },
    ],
  },
};

/** Cloudflare en memoria: zona, ajustes, entrypoints de rulesets y registros DNS. */
function cloudflareSimulado(inicial = {}) {
  const estado = {
    ajustes: { ssl: 'full', min_tls_version: '1.0', security_header: {}, ...inicial.ajustes },
    rulesets: { ...inicial.rulesets },
    dns: [...(inicial.dns ?? [])],
  };
  const llamadas = [];
  let siguienteId = 1;
  const ok = (result) => new Response(JSON.stringify({ success: true, errors: [], result }));
  const noEncontrado = () =>
    new Response(
      JSON.stringify({ success: false, errors: [{ code: 10003, message: 'not found' }] }),
      {
        status: 404,
      },
    );

  const fetchSimulado = async (url, opciones = {}) => {
    const u = new URL(url);
    const metodo = opciones.method ?? 'GET';
    const ruta = u.pathname.replace('/client/v4', '');
    const cuerpo = opciones.body ? JSON.parse(opciones.body) : undefined;
    llamadas.push({ metodo, ruta, cuerpo, cabeceras: opciones.headers });

    if (metodo === 'GET' && ruta === '/zones') {
      return ok(u.searchParams.get('name') === 'impulsov.com' ? [{ id: 'zona-1' }] : []);
    }
    let m = /^\/zones\/zona-1\/settings\/(\w+)$/.exec(ruta);
    if (m) {
      if (metodo === 'PATCH') estado.ajustes[m[1]] = cuerpo.value;
      return ok({ id: m[1], value: estado.ajustes[m[1]] });
    }
    m = /^\/zones\/zona-1\/rulesets\/phases\/(\w+)\/entrypoint$/.exec(ruta);
    if (m) {
      if (metodo === 'PUT') {
        estado.rulesets[m[1]] = cuerpo.rules.map((r, i) => ({
          id: `regla-${i}`,
          version: '1',
          last_updated: '2026-11-29T00:00:00Z',
          enabled: true,
          ...r,
        }));
      } else if (!estado.rulesets[m[1]]) {
        return noEncontrado();
      }
      return ok({ id: `rs-${m[1]}`, phase: m[1], rules: estado.rulesets[m[1]] });
    }
    if (ruta === '/zones/zona-1/dns_records') {
      if (metodo === 'GET') {
        const nombre = u.searchParams.get('name');
        const tipo = u.searchParams.get('type');
        return ok(estado.dns.filter((r) => r.name === nombre && r.type === tipo));
      }
      const registro = { id: `dns-${siguienteId++}`, ...cuerpo };
      estado.dns.push(registro);
      return ok(registro);
    }
    m = /^\/zones\/zona-1\/dns_records\/([\w-]+)$/.exec(ruta);
    if (m && (metodo === 'PATCH' || metodo === 'PUT')) {
      const registro = estado.dns.find((r) => r.id === m[1]);
      Object.assign(registro, cuerpo);
      return ok(registro);
    }
    // Reglas sueltas (regla-carga): POST añade al final, DELETE quita por id.
    m = /^\/zones\/zona-1\/rulesets\/rs-(\w+)\/rules(?:\/([\w-]+))?$/.exec(ruta);
    if (m && estado.rulesets[m[1]]) {
      if (metodo === 'POST' && !m[2]) {
        estado.rulesets[m[1]].push({ id: `regla-${siguienteId++}`, ...cuerpo });
      } else if (metodo === 'DELETE' && m[2]) {
        const antes = estado.rulesets[m[1]].length;
        estado.rulesets[m[1]] = estado.rulesets[m[1]].filter((r) => r.id !== m[2]);
        if (estado.rulesets[m[1]].length === antes) return noEncontrado();
      } else {
        throw new Error(`Llamada no simulada: ${metodo} ${ruta}`);
      }
      return ok({ id: `rs-${m[1]}`, phase: m[1], rules: estado.rulesets[m[1]] });
    }
    throw new Error(`Llamada no simulada: ${metodo} ${ruta}`);
  };
  return { estado, llamadas, fetchSimulado };
}

function contexto(cf, env = ENV) {
  const salida = [];
  return {
    ctx: crearContexto({ env, fetch: cf.fetchSimulado, log: (l) => salida.push(l) }),
    salida,
  };
}

const escrituras = (llamadas) => llamadas.filter((l) => l.metodo !== 'GET');

describe('cargarConfiguracion', () => {
  it('sustituye ${VAR} desde el entorno', () => {
    const { config } = cargarConfiguracion(PLANTILLA, ENV);
    const regla = config.rulesets.http_request_late_transform[0];
    assert.equal(regla.action_parameters.headers['X-Origen-Borde'].value, SECRETO_PROD);
  });

  it('falla si falta alguna variable, nombrándola sin mostrar otros valores', () => {
    assert.throws(
      () => cargarConfiguracion(PLANTILLA, { ORIGEN_BORDE_PROD: SECRETO_PROD }),
      (error) =>
        /ORIGEN_BORDE_STAGING/.test(error.message) && !error.message.includes(SECRETO_PROD),
    );
  });

  it('falla si quedan valores PENDIENTE (por ejemplo, el destino de Railway antes de T022)', () => {
    const pendiente = structuredClone(PLANTILLA);
    pendiente.dns[1].contenido = 'PENDIENTE_T022';
    assert.throws(() => cargarConfiguracion(pendiente, ENV), /PENDIENTE.*api\.impulsov\.com/s);
  });
});

describe('aplicar', () => {
  it('hace PATCH de cada ajuste de zona distinto', async () => {
    const cf = cloudflareSimulado();
    const { ctx } = contexto(cf);
    await aplicar(ctx, cargarConfiguracion(PLANTILLA, ENV));
    const parches = cf.llamadas.filter(
      (l) => l.metodo === 'PATCH' && l.ruta.includes('/settings/'),
    );
    assert.deepEqual(parches.map((l) => l.ruta.split('/').pop()).sort(), [
      'min_tls_version',
      'security_header',
      'ssl',
    ]);
    assert.equal(cf.estado.ajustes.ssl, 'strict');
    assert.equal(cf.estado.ajustes.security_header.strict_transport_security.max_age, 31536000);
  });

  it('hace PUT de cada fase con sus reglas (por ref) y los secretos sustituidos', async () => {
    const cf = cloudflareSimulado();
    const { ctx } = contexto(cf);
    await aplicar(ctx, cargarConfiguracion(PLANTILLA, ENV));
    const puts = cf.llamadas.filter((l) => l.metodo === 'PUT');
    assert.deepEqual(puts.map((l) => l.ruta.split('/')[5]).sort(), [
      'http_request_dynamic_redirect',
      'http_request_late_transform',
    ]);
    const transform = puts.find((l) => l.ruta.includes('late_transform'));
    assert.deepEqual(
      transform.cuerpo.rules.map((r) => r.ref),
      ['origen-prod', 'origen-staging'],
    );
    assert.equal(
      transform.cuerpo.rules[1].action_parameters.headers['X-Origen-Borde'].value,
      SECRETO_STAGING,
    );
  });

  it('crea los registros DNS que faltan y actualiza los distintos, sin duplicar', async () => {
    const cf = cloudflareSimulado({
      dns: [
        {
          id: 'dns-viejo',
          name: 'api.impulsov.com',
          type: 'CNAME',
          content: 'viejo.up.railway.app',
          proxied: false,
        },
      ],
    });
    const { ctx } = contexto(cf);
    await aplicar(ctx, cargarConfiguracion(PLANTILLA, ENV));
    assert.equal(cf.estado.dns.length, 2);
    const api = cf.estado.dns.find((r) => r.name === 'api.impulsov.com');
    assert.equal(api.id, 'dns-viejo');
    assert.equal(api.content, 'abc.up.railway.app');
    assert.equal(api.proxied, true);
    assert.ok(cf.estado.dns.some((r) => r.name === 'www.impulsov.com' && r.content === '100::'));
  });

  it('--sin-proxy deja esos registros en nube gris (primera emisión del certificado, R-11)', async () => {
    const cf = cloudflareSimulado();
    const { ctx } = contexto(cf);
    await aplicar(ctx, cargarConfiguracion(PLANTILLA, ENV), { sinProxy: ['api.impulsov.com'] });
    assert.equal(cf.estado.dns.find((r) => r.name === 'api.impulsov.com').proxied, false);
    assert.equal(cf.estado.dns.find((r) => r.name === 'www.impulsov.com').proxied, true);
  });

  it('es idempotente: la segunda vez no escribe nada', async () => {
    const cf = cloudflareSimulado();
    const { ctx } = contexto(cf);
    await aplicar(ctx, cargarConfiguracion(PLANTILLA, ENV));
    const antes = escrituras(cf.llamadas).length;
    await aplicar(ctx, cargarConfiguracion(PLANTILLA, ENV));
    assert.equal(escrituras(cf.llamadas).length, antes);
  });

  it('un error de la API (success: false) es un fallo', async () => {
    const cf = cloudflareSimulado();
    const ctx = crearContexto({
      env: ENV,
      fetch: async () =>
        new Response(
          JSON.stringify({
            success: false,
            errors: [{ code: 9109, message: 'Invalid access token' }],
          }),
          {
            status: 403,
          },
        ),
      log: () => {},
    });
    await assert.rejects(aplicar(ctx, cargarConfiguracion(PLANTILLA, ENV)), /Invalid access token/);
    assert.equal(cf.llamadas.length, 0);
  });
});

/** Plantilla con la regla de límite de peticiones (§5): lleva `ratelimit` además de la acción. */
const CON_LIMITE = {
  ...PLANTILLA,
  rulesets: {
    ...PLANTILLA.rulesets,
    http_ratelimit: [
      {
        ref: 'limite-auth',
        description: 'Límite de autenticación',
        expression: 'http.request.uri.path in {"/api/v1/auth/login"}',
        action: 'block',
        action_parameters: {
          response: { status_code: 429, content_type: 'application/json', content: '{}' },
        },
        ratelimit: {
          characteristics: ['ip.src', 'cf.colo.id'],
          period: 10,
          requests_per_period: 50,
          mitigation_timeout: 10,
        },
      },
    ],
  },
};

describe('límite de peticiones (T065)', () => {
  it('aplicar envía el bloque ratelimit de la regla', async () => {
    const cf = cloudflareSimulado();
    const { ctx } = contexto(cf);
    await aplicar(ctx, cargarConfiguracion(CON_LIMITE, ENV));
    const put = cf.llamadas.find((l) => l.metodo === 'PUT' && l.ruta.includes('http_ratelimit'));
    assert.deepEqual(
      put.cuerpo.rules[0].ratelimit,
      CON_LIMITE.rulesets.http_ratelimit[0].ratelimit,
    );
    assert.deepEqual(await verificar(ctx, cargarConfiguracion(CON_LIMITE, ENV)), []);
  });

  it('verificar detecta un ratelimit cambiado a mano en el panel', async () => {
    const cf = cloudflareSimulado();
    const { ctx } = contexto(cf);
    await aplicar(ctx, cargarConfiguracion(CON_LIMITE, ENV));
    cf.estado.rulesets.http_ratelimit[0].ratelimit.requests_per_period = 500;
    const diferencias = await verificar(ctx, cargarConfiguracion(CON_LIMITE, ENV));
    assert.deepEqual(
      diferencias.map((d) => d.donde),
      ['regla http_ratelimit/limite-auth'],
    );
    assert.equal(diferencias[0].actual.ratelimit.requests_per_period, 500);
  });
});

describe('verificar', () => {
  it('no escribe y devuelve las diferencias', async () => {
    const cf = cloudflareSimulado();
    const { ctx } = contexto(cf);
    const diferencias = await verificar(ctx, cargarConfiguracion(PLANTILLA, ENV));
    assert.equal(escrituras(cf.llamadas).length, 0);
    const claves = diferencias.map((d) => d.donde);
    assert.ok(claves.includes('ajuste ssl'));
    assert.ok(claves.includes('dns www.impulsov.com AAAA'));
    assert.ok(claves.includes('regla http_request_dynamic_redirect/www-a-raiz'));
  });

  it('después de aplicar no hay diferencias', async () => {
    const cf = cloudflareSimulado();
    const { ctx } = contexto(cf);
    await aplicar(ctx, cargarConfiguracion(PLANTILLA, ENV));
    assert.deepEqual(await verificar(ctx, cargarConfiguracion(PLANTILLA, ENV)), []);
  });

  it('informa una regla de más en una fase gestionada', async () => {
    const cf = cloudflareSimulado();
    const { ctx } = contexto(cf);
    await aplicar(ctx, cargarConfiguracion(PLANTILLA, ENV));
    cf.estado.rulesets.http_request_dynamic_redirect.push({
      ref: 'manual',
      expression: 'true',
      action: 'redirect',
    });
    const diferencias = await verificar(ctx, cargarConfiguracion(PLANTILLA, ENV));
    assert.deepEqual(
      diferencias.map((d) => d.donde),
      ['regla http_request_dynamic_redirect/manual'],
    );
  });

  it('detecta un secreto de origen distinto sin mostrar ninguno de los dos valores', async () => {
    const cf = cloudflareSimulado();
    const { ctx } = contexto(cf);
    await aplicar(ctx, cargarConfiguracion(PLANTILLA, ENV));
    const otro = { ...ENV, ORIGEN_BORDE_PROD: 'q'.repeat(40) };
    const diferencias = await verificar(ctx, cargarConfiguracion(PLANTILLA, otro));
    assert.equal(diferencias.length, 1);
    assert.equal(diferencias[0].donde, 'regla http_request_late_transform/origen-prod');
    const texto = JSON.stringify(diferencias);
    assert.ok(!texto.includes(SECRETO_PROD) && !texto.includes('q'.repeat(40)));
    assert.ok(texto.includes('[oculto]'));
  });
});

describe('CLI', () => {
  function dependencias(cf, env = ENV) {
    const salida = [];
    return {
      salida,
      deps: {
        env,
        fetch: cf.fetchSimulado,
        log: (l) => salida.push(l),
        leerConfiguracion: () => structuredClone(PLANTILLA),
      },
    };
  }

  it('aplicar sale con 0 y --verificar después también', async () => {
    const cf = cloudflareSimulado();
    const { deps } = dependencias(cf);
    assert.equal(await ejecutar(['aplicar'], deps), 0);
    assert.equal(await ejecutar(['--verificar'], deps), 0);
  });

  it('--verificar sale con 1 si hay diferencias y no escribe', async () => {
    const cf = cloudflareSimulado();
    const { deps, salida } = dependencias(cf);
    assert.equal(await ejecutar(['--verificar'], deps), 1);
    assert.equal(escrituras(cf.llamadas).length, 0);
    assert.ok(salida.some((l) => l.includes('ajuste ssl')));
  });

  it('--verificar acepta el token de solo lectura', async () => {
    const cf = cloudflareSimulado();
    const env = { ...ENV, CLOUDFLARE_BORDE_TOKEN: '', CLOUDFLARE_LECTURA_TOKEN: 'solo-lectura' };
    const { deps } = dependencias(cf, env);
    await ejecutar(['--verificar'], deps);
    assert.equal(cf.llamadas[0].cabeceras.Authorization, 'Bearer solo-lectura');
  });

  it('nunca imprime los valores sustituidos ni el token, ni siquiera en un error', async () => {
    const cf = cloudflareSimulado();
    const { deps, salida } = dependencias(cf);
    await ejecutar(['aplicar'], deps);
    await ejecutar(['--verificar'], deps);
    const conError = {
      ...deps,
      fetch: async () => {
        throw new Error(`fallo con ${SECRETO_PROD} y ${TOKEN}`);
      },
    };
    assert.equal(await ejecutar(['aplicar'], conError), 1);
    const texto = salida.join('\n');
    for (const valor of [SECRETO_PROD, SECRETO_STAGING, TOKEN]) {
      assert.ok(!texto.includes(valor), 'se imprimió un valor secreto');
    }
    assert.ok(texto.includes('[oculto]'));
  });

  it('sin token termina con un error claro', async () => {
    const cf = cloudflareSimulado();
    const { deps, salida } = dependencias(cf, { ...ENV, CLOUDFLARE_BORDE_TOKEN: '' });
    assert.equal(await ejecutar(['aplicar'], deps), 1);
    assert.ok(salida.some((l) => l.includes('CLOUDFLARE_BORDE_TOKEN')));
    assert.equal(cf.llamadas.length, 0);
  });

  it('un comando desconocido muestra el uso', async () => {
    const cf = cloudflareSimulado();
    const { deps, salida } = dependencias(cf);
    assert.equal(await ejecutar(['borrar'], deps), 1);
    assert.ok(salida.join('\n').includes('Uso'));
  });
});

describe('regla temporal de la prueba de carga (T095)', () => {
  const SECRETO = 'c'.repeat(48);
  const CUSTOM = {
    http_request_firewall_custom: [
      {
        id: 'bloq-1',
        ref: 'bloquear-internos',
        expression: 'http.request.uri.path eq "/metrics"',
        action: 'block',
        enabled: true,
      },
    ],
  };
  const conCustom = () => cloudflareSimulado({ rulesets: structuredClone(CUSTOM) });

  it('la regla exceptúa solo http_ratelimit, solo en api-staging y con la cabecera secreta', () => {
    const regla = reglaCarga({ secreto: SECRETO });
    assert.equal(regla.action, 'skip');
    assert.deepEqual(regla.action_parameters, { phases: ['http_ratelimit'] });
    assert.match(regla.expression, /^http\.host eq "api-staging\.impulsov\.com" and /);
    assert.ok(regla.expression.includes(`["x-prueba-carga"][*] eq "${SECRETO}"`));
    assert.ok(!regla.expression.includes('"api.impulsov.com"'));
  });

  it('rechaza un secreto corto o con caracteres que romperían la expresión', () => {
    assert.throws(() => reglaCarga({ secreto: 'corto' }), /32 caracteres/);
    assert.throws(() => reglaCarga({}), /SECRETO_CARGA.*--ip/);
    assert.throws(() => reglaCarga({ secreto: `${'a'.repeat(40)}" or true or "` }), /32/);
  });

  it('registra cada salto en Security → Events (logging)', () => {
    assert.deepEqual(reglaCarga({ secreto: SECRETO }).logging, { enabled: true });
  });

  it('con cabecera e IP exceptúa cualquiera de las dos, siempre solo en api-staging', () => {
    const regla = reglaCarga({ secreto: SECRETO, ip: '20.1.2.3' });
    assert.equal(
      regla.expression,
      `http.host eq "api-staging.impulsov.com" and (any(http.request.headers["x-prueba-carga"][*] eq "${SECRETO}") or ip.src eq 20.1.2.3)`,
    );
  });

  it('variante por IP', () => {
    const regla = reglaCarga({ ip: '20.1.2.3' });
    assert.equal(
      regla.expression,
      'http.host eq "api-staging.impulsov.com" and ip.src eq 20.1.2.3',
    );
    assert.throws(() => reglaCarga({ ip: '20.1.2.3 or true' }), /IP válida/);
  });

  it('crear añade la regla sin tocar las demás reglas personalizadas', async () => {
    const cf = conCustom();
    const { ctx } = contexto(cf);
    await crearReglaCarga(ctx, 'impulsov.com', { secreto: SECRETO });
    const reglas = cf.estado.rulesets.http_request_firewall_custom;
    assert.deepEqual(
      reglas.map((r) => r.ref),
      ['bloquear-internos', 'prueba-carga'],
    );
    assert.deepEqual(reglas[0], CUSTOM.http_request_firewall_custom[0]);
    assert.equal(cf.llamadas.filter((l) => l.metodo === 'PUT').length, 0);
  });

  it('crear dos veces deja una sola regla', async () => {
    const cf = conCustom();
    const { ctx } = contexto(cf);
    await crearReglaCarga(ctx, 'impulsov.com', { secreto: SECRETO });
    await crearReglaCarga(ctx, 'impulsov.com', { secreto: 'd'.repeat(48) });
    const refs = cf.estado.rulesets.http_request_firewall_custom.map((r) => r.ref);
    assert.deepEqual(refs, ['bloquear-internos', 'prueba-carga']);
  });

  it('borrar la quita, deja las demás y es idempotente', async () => {
    const cf = conCustom();
    const { ctx } = contexto(cf);
    await crearReglaCarga(ctx, 'impulsov.com', { secreto: SECRETO });
    assert.equal(await borrarReglaCarga(ctx, 'impulsov.com'), 1);
    assert.equal(await borrarReglaCarga(ctx, 'impulsov.com'), 0);
    assert.deepEqual(
      cf.estado.rulesets.http_request_firewall_custom,
      CUSTOM.http_request_firewall_custom,
    );
  });

  it('--verificar informa una regla prueba-carga sobrante', async () => {
    const plantilla = structuredClone(PLANTILLA);
    plantilla.rulesets.http_request_firewall_custom = [
      {
        ref: 'bloquear-internos',
        expression: 'http.request.uri.path eq "/metrics"',
        action: 'block',
      },
    ];
    const cf = cloudflareSimulado();
    const { ctx } = contexto(cf);
    await aplicar(ctx, cargarConfiguracion(plantilla, ENV));
    await crearReglaCarga(ctx, 'impulsov.com', { secreto: SECRETO });
    const diferencias = await verificar(ctx, cargarConfiguracion(plantilla, ENV));
    assert.deepEqual(
      diferencias.map((d) => d.donde),
      ['regla http_request_firewall_custom/prueba-carga'],
    );
    assert.ok(!JSON.stringify(diferencias).includes(SECRETO));
  });

  it('CLI: usa CLOUDFLARE_WAF_TOKEN y SECRETO_CARGA y nunca imprime el secreto', async () => {
    const cf = conCustom();
    const salida = [];
    const deps = {
      env: { CLOUDFLARE_WAF_TOKEN: 'token-waf', SECRETO_CARGA: SECRETO },
      fetch: cf.fetchSimulado,
      log: (l) => salida.push(l),
      leerConfiguracion: () => structuredClone(PLANTILLA),
    };
    assert.equal(await ejecutar(['regla-carga', 'crear'], deps), 0);
    assert.equal(cf.llamadas[0].cabeceras.Authorization, 'Bearer token-waf');
    assert.equal(await ejecutar(['regla-carga', 'borrar'], deps), 0);
    assert.equal(await ejecutar(['regla-carga', 'otra'], deps), 1);
    const texto = salida.join('\n');
    assert.ok(!texto.includes(SECRETO) && !texto.includes('token-waf'));
    assert.equal(cf.estado.rulesets.http_request_firewall_custom.length, 1);
  });

  it('CLI: con CLOUDFLARE_ZONA_ID no busca la zona; --ip crea la variante por IP', async () => {
    const cf = conCustom();
    const deps = {
      env: { CLOUDFLARE_WAF_TOKEN: 'token-waf', CLOUDFLARE_ZONA_ID: 'zona-1' },
      fetch: cf.fetchSimulado,
      log: () => {},
      leerConfiguracion: () => structuredClone(PLANTILLA),
    };
    assert.equal(await ejecutar(['regla-carga', 'crear', '--ip=20.1.2.3'], deps), 0);
    assert.ok(!cf.llamadas.some((l) => l.ruta === '/zones'));
    assert.match(
      cf.estado.rulesets.http_request_firewall_custom[1].expression,
      /ip\.src eq 20\.1\.2\.3$/,
    );
  });

  it('CLI: sin token falla sin llamar a Cloudflare', async () => {
    const cf = conCustom();
    const salida = [];
    const deps = {
      env: { SECRETO_CARGA: SECRETO },
      fetch: cf.fetchSimulado,
      log: (l) => salida.push(l),
      leerConfiguracion: () => structuredClone(PLANTILLA),
    };
    assert.equal(await ejecutar(['regla-carga', 'crear'], deps), 1);
    assert.equal(cf.llamadas.length, 0);
    assert.ok(salida.some((l) => l.includes('CLOUDFLARE_WAF_TOKEN')));
  });
});

describe('borde.json del repositorio', () => {
  const real = JSON.parse(readFileSync(new URL('./borde.json', import.meta.url), 'utf8'));

  it('tiene los ajustes de zona del contrato (§2)', () => {
    assert.equal(real.zona, 'impulsov.com');
    assert.equal(real.ajustes.ssl, 'strict');
    assert.equal(real.ajustes.min_tls_version, '1.2');
    assert.equal(real.ajustes.tls_1_3, 'on');
    assert.equal(real.ajustes.always_use_https, 'on');
    assert.equal(real.ajustes.automatic_https_rewrites, 'on');
    assert.deepEqual(real.ajustes.security_header.strict_transport_security, {
      enabled: true,
      max_age: 31536000,
      include_subdomains: true,
      preload: false,
      nosniff: true,
    });
  });

  it('tiene los registros DNS del contrato (§1), sin los dominios de los Workers', () => {
    const nombres = real.dns.map((r) => `${r.nombre} ${r.tipo}`);
    assert.ok(nombres.includes('www.impulsov.com AAAA'));
    assert.ok(nombres.includes('api.impulsov.com CNAME'));
    assert.ok(nombres.includes('api-staging.impulsov.com CNAME'));
    assert.ok(
      !real.dns.some((r) => r.nombre === 'impulsov.com' || r.nombre === 'staging.impulsov.com'),
    );
    for (const r of real.dns) {
      assert.ok(r.nombre.split('.').length <= 4, `${r.nombre}: más de un nivel de subdominio`);
    }
  });

  it('tiene la redirección www (§3) y las transformaciones (§7), con los secretos como ${VAR}', () => {
    assert.deepEqual(
      real.rulesets.http_request_dynamic_redirect.map((r) => r.ref),
      ['www-a-raiz'],
    );
    assert.deepEqual(
      real.rulesets.http_request_late_transform.map((r) => r.ref),
      ['origen-prod', 'origen-staging'],
    );
    assert.deepEqual(
      real.rulesets.http_response_headers_transform.map((r) => r.ref),
      ['noindex-staging', 'noindex-api', 'assets-html-sin-cache'],
    );
    const texto = JSON.stringify(real.rulesets.http_request_late_transform);
    assert.ok(texto.includes('${ORIGEN_BORDE_PROD}') && texto.includes('${ORIGEN_BORDE_STAGING}'));
  });

  it('tiene la caché (§6): solo GET público sin Authorization, y el resto de la API sin caché', () => {
    const reglas = real.rulesets.http_request_cache_settings;
    assert.deepEqual(
      reglas.map((r) => r.ref),
      ['cache-publico-api', 'sin-cache-api'],
    );
    const [publica, resto] = reglas;
    assert.ok(reglas.every((r) => r.action === 'set_cache_settings'));
    assert.deepEqual(publica.action_parameters, {
      cache: true,
      edge_ttl: { mode: 'respect_origin' },
      browser_ttl: { mode: 'respect_origin' },
    });
    assert.deepEqual(resto.action_parameters, { cache: false });
    for (const parte of [
      'http.request.method eq "GET"',
      'starts_with(http.request.uri.path, "/api/v1/carreras/opciones")',
      'http.request.uri.path eq "/api/v1/documentos-legales/vigentes"',
      'not any(lower(http.request.headers.names[*])[*] eq "authorization")',
    ]) {
      assert.ok(publica.expression.includes(parte), parte);
    }
    const hosts = 'http.host in {"api.impulsov.com" "api-staging.impulsov.com"}';
    assert.ok(publica.expression.startsWith(`${hosts} and `));
    assert.equal(resto.expression, `${hosts} and not (${publica.expression})`);
  });

  it('bloquea /metrics de las dos APIs y /api/docs solo en producción (§4, bloquear-internos)', () => {
    const reglas = real.rulesets.http_request_firewall_custom;
    assert.deepEqual(
      reglas.map((r) => r.ref),
      ['bloquear-internos'],
    );
    const [regla] = reglas;
    assert.equal(regla.action, 'block');
    assert.equal(
      regla.expression,
      '(http.host in {"api.impulsov.com" "api-staging.impulsov.com"} and http.request.uri.path eq "/metrics") or (http.host eq "api.impulsov.com" and starts_with(http.request.uri.path, "/api/docs"))',
    );
  });

  it('limita las rutas de autenticación: 50 cada 10 s por IP, 429 en JSON (§5, limite-auth)', () => {
    const reglas = real.rulesets.http_ratelimit;
    assert.deepEqual(
      reglas.map((r) => r.ref),
      ['limite-auth'],
    );
    const [regla] = reglas;
    // Plan gratuito (R-12): la expresión solo puede usar la ruta; no filtra por host ni método.
    assert.equal(
      regla.expression,
      'http.request.uri.path in {"/api/v1/auth/login" "/api/v1/auth/registro" "/api/v1/auth/password"}',
    );
    assert.doesNotMatch(regla.expression, /http.host|http.request.method/);
    assert.deepEqual(regla.ratelimit, {
      characteristics: ['ip.src', 'cf.colo.id'],
      period: 10,
      requests_per_period: 50,
      mitigation_timeout: 10,
    });
    assert.equal(regla.action, 'block');
    const { response } = regla.action_parameters;
    assert.equal(response.status_code, 429);
    assert.equal(response.content_type, 'application/json');
    assert.deepEqual(JSON.parse(response.content), {
      type: 'about:blank',
      title: 'Demasiadas solicitudes',
      status: 429,
      code: 'limite_borde',
    });
  });

  it('el HTML servido en /assets/ (archivo inexistente) no se guarda (§7)', () => {
    const regla = real.rulesets.http_response_headers_transform.find(
      (r) => r.ref === 'assets-html-sin-cache',
    );
    assert.match(regla.expression, /"impulsov\.com" "staging\.impulsov\.com"/);
    assert.match(regla.expression, /starts_with\(http\.request\.uri\.path, "\/assets\/"\)/);
    assert.match(regla.expression, /content-type.*text\/html/);
    assert.deepEqual(regla.action_parameters.headers, {
      'Cache-Control': { operation: 'set', value: 'no-store' },
    });
  });

  it('se carga con los secretos definidos; solo faltan los valores de Railway de T022', () => {
    // Mientras T022 no esté hecha, lo único que puede faltar son los valores PENDIENTE de Railway.
    try {
      cargarConfiguracion(real, ENV);
    } catch (error) {
      assert.match(error.message, /PENDIENTE/);
      assert.doesNotMatch(error.message, /variable/i);
    }
  });
});
