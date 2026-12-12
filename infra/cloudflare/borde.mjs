#!/usr/bin/env node
// Aplica y verifica la configuración del borde de Cloudflare (zona impulsov.com) desde
// infra/cloudflare/borde.json. Node 22, sin dependencias. Contrato:
// specs/002-infra-despliegue/contracts/borde-cloudflare.md · research R-10 y R-11.
//
//   node infra/cloudflare/borde.mjs aplicar [--sin-proxy=api.impulsov.com,api-staging.impulsov.com]
//   node infra/cloudflare/borde.mjs --verificar [--sin-proxy=…]
//   node infra/cloudflare/borde.mjs regla-carga crear [--ip=<IP del runner>]
//   node infra/cloudflare/borde.mjs regla-carga borrar
//
// - aplicar: escribe solo lo que difiere (idempotente). PATCH de ajustes de zona, PUT de cada
//   fase de rulesets (reemplaza la fase entera) y alta o cambio de registros DNS.
// - --verificar: solo lectura; sale con 1 si algo difiere de borde.json.
// - --sin-proxy: esos registros quedan en nube gris (primera emisión del certificado de
//   Railway, R-11); después se vuelve a aplicar sin la opción.
// - regla-carga: crea o borra la regla temporal `prueba-carga` (Skip de http_ratelimit en
//   api-staging, research R-12) sin tocar las demás reglas. Solo la usa carga.yml. Secreto en
//   SECRETO_CARGA (por cabecera `x-prueba-carga`) o, con --ip, por la IP del runner.
//
// Variables: CLOUDFLARE_BORDE_TOKEN (aplicar), CLOUDFLARE_LECTURA_TOKEN (--verificar) o
// CLOUDFLARE_WAF_TOKEN (regla-carga), opcionalmente CLOUDFLARE_ZONA_ID, y las
// ${VAR} de borde.json (ORIGEN_BORDE_PROD y ORIGEN_BORDE_STAGING). El repositorio y sus logs
// son públicos: nunca se imprimen el token ni los valores sustituidos.

import { readFileSync } from 'node:fs';
import { isIP } from 'node:net';
import { pathToFileURL } from 'node:url';

export const URL_API = 'https://api.cloudflare.com/client/v4';
const OCULTO = '[oculto]';

class ErrorBorde extends Error {}

// --- Configuración ---

const esComentario = (clave) => clave.startsWith('_') || clave === 'comentario';

/**
 * Sustituye `${VAR}` por el valor del entorno y comprueba que no queden valores PENDIENTE.
 * Devuelve la configuración lista, los valores secretos (para ocultarlos) y las reglas que los
 * llevan.
 */
export function cargarConfiguracion(plantilla, env) {
  const faltan = new Set();
  const secretos = new Set();

  const sustituir = (valor) => {
    if (typeof valor === 'string') {
      return valor.replace(/\$\{([A-Z0-9_]+)\}/g, (_todo, nombre) => {
        const real = env[nombre];
        if (!real) {
          faltan.add(nombre);
          return '';
        }
        secretos.add(real);
        return real;
      });
    }
    if (Array.isArray(valor)) return valor.map(sustituir);
    if (valor && typeof valor === 'object') {
      return Object.fromEntries(
        Object.entries(valor)
          .filter(([clave]) => !esComentario(clave) || clave === 'comentario')
          .map(([clave, v]) => [clave, sustituir(v)]),
      );
    }
    return valor;
  };

  const config = sustituir(plantilla);
  if (faltan.size > 0) {
    throw new ErrorBorde(`Faltan variables de entorno: ${[...faltan].sort().join(', ')}.`);
  }

  const pendientes = [];
  for (const r of config.dns ?? []) {
    if (`${r.nombre} ${r.contenido}`.includes('PENDIENTE')) {
      pendientes.push(`dns ${r.comentario ?? r.nombre} (${r.tipo})`);
    }
  }
  for (const [fase, reglas] of Object.entries(config.rulesets ?? {})) {
    for (const regla of reglas) {
      if (JSON.stringify(regla).includes('PENDIENTE'))
        pendientes.push(`regla ${fase}/${regla.ref}`);
    }
  }
  if (pendientes.length > 0) {
    throw new ErrorBorde(
      `Hay valores PENDIENTE en borde.json (los da Railway al conectar los dominios, T022):\n- ${pendientes.join('\n- ')}`,
    );
  }

  const reglasSecretas = new Set();
  for (const [fase, reglas] of Object.entries(plantilla.rulesets ?? {})) {
    for (const regla of reglas) {
      if (JSON.stringify(regla).includes('${')) reglasSecretas.add(`${fase}/${regla.ref}`);
    }
  }
  return { config, secretos: [...secretos], reglasSecretas };
}

// --- Cliente ---

export function crearContexto({
  env = process.env,
  fetch = globalThis.fetch,
  log = (linea) => console.error(linea),
} = {}) {
  const token = env.CLOUDFLARE_BORDE_TOKEN || env.CLOUDFLARE_LECTURA_TOKEN || '';
  // Con CLOUDFLARE_ZONA_ID no hace falta buscar la zona (un token solo de WAF puede no listarla).
  let zona = env.CLOUDFLARE_ZONA_ID || undefined;

  async function llamar(metodo, ruta, cuerpo, { permitir404 = false } = {}) {
    if (!token) throw new ErrorBorde('Falta CLOUDFLARE_BORDE_TOKEN (o CLOUDFLARE_LECTURA_TOKEN).');
    const respuesta = await fetch(`${URL_API}${ruta}`, {
      method: metodo,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    });
    if (permitir404 && respuesta.status === 404) return null;
    const datos = await respuesta.json().catch(() => ({}));
    if (!respuesta.ok || datos.success === false) {
      const mensajes = (datos.errors ?? []).map((e) => `${e.code}: ${e.message}`).join('; ');
      throw new ErrorBorde(
        `Cloudflare respondió HTTP ${respuesta.status} en ${metodo} ${ruta.split('?')[0]}${mensajes ? ` (${mensajes})` : ''}.`,
      );
    }
    return datos.result;
  }

  async function idZona(nombre) {
    if (!zona) {
      const resultado = await llamar('GET', `/zones?name=${encodeURIComponent(nombre)}`);
      zona = resultado?.[0]?.id;
      if (!zona)
        throw new ErrorBorde(`La zona ${nombre} no existe o el token no tiene acceso a ella.`);
    }
    return zona;
  }

  return { env, token, log, llamar, idZona };
}

// --- Comparación ---

/** `true` si todo lo de `esperado` está igual en `actual` (Cloudflare añade campos propios). */
function contiene(esperado, actual) {
  if (Array.isArray(esperado)) {
    return (
      Array.isArray(actual) &&
      esperado.length === actual.length &&
      esperado.every((v, i) => contiene(v, actual[i]))
    );
  }
  if (esperado && typeof esperado === 'object') {
    return (
      Boolean(actual) &&
      typeof actual === 'object' &&
      Object.entries(esperado).every(([clave, v]) => contiene(v, actual[clave]))
    );
  }
  return esperado === actual;
}

// `ratelimit`: solo en la fase http_ratelimit (periodo, umbral y características, §5).
const CAMPOS_REGLA = [
  'ref',
  'description',
  'expression',
  'action',
  'action_parameters',
  'ratelimit',
];

const reglaParaApi = (regla) => ({
  ...Object.fromEntries(
    CAMPOS_REGLA.filter((c) => regla[c] !== undefined).map((c) => [c, regla[c]]),
  ),
  enabled: true,
});

function reglaIgual(esperada, actual) {
  return actual?.enabled !== false && contiene(reglaParaApi(esperada), actual);
}

/**
 * Resumen de una regla para mostrar. En las que llevan secretos (y en las sobrantes, que pueden
 * ser la regla temporal de la carga) se ocultan los valores de cabecera, también en la expresión.
 */
function resumenRegla(regla, secreta) {
  if (!regla) return null;
  const resumen = Object.fromEntries(
    ['expression', 'action', 'action_parameters', 'ratelimit', 'enabled']
      .filter((c) => regla[c] !== undefined)
      .map((c) => [c, regla[c]]),
  );
  if (secreta && typeof resumen.expression === 'string') {
    // Valores comparados con cabeceras (x-prueba-carga, x-humo): son secretos.
    resumen.expression = resumen.expression.replace(
      /(http\.request\.headers\["[^"]+"\]\[\*\] eq ")[^"]*"/g,
      `$1${OCULTO}"`,
    );
  }
  if (!secreta || !resumen.action_parameters?.headers) return resumen;
  const headers = Object.fromEntries(
    Object.entries(resumen.action_parameters.headers).map(([nombre, h]) => [
      nombre,
      { ...h, value: OCULTO },
    ]),
  );
  return { ...resumen, action_parameters: { ...resumen.action_parameters, headers } };
}

// --- Plan: diferencias y acciones ---

async function planificar(ctx, cargada, { sinProxy = [] } = {}) {
  const { config, reglasSecretas } = cargada;
  const zona = await ctx.idZona(config.zona);
  const diferencias = [];
  const acciones = [];

  for (const [ajuste, valor] of Object.entries(config.ajustes ?? {})) {
    const actual = await ctx.llamar('GET', `/zones/${zona}/settings/${ajuste}`);
    if (!contiene(valor, actual?.value)) {
      diferencias.push({
        donde: `ajuste ${ajuste}`,
        esperado: valor,
        actual: actual?.value ?? null,
      });
      acciones.push({
        descripcion: `ajuste ${ajuste}`,
        ejecutar: () => ctx.llamar('PATCH', `/zones/${zona}/settings/${ajuste}`, { value: valor }),
      });
    }
  }

  for (const registro of config.dns ?? []) {
    const proxied = sinProxy.includes(registro.nombre) ? false : registro.proxied;
    const donde = `dns ${registro.nombre} ${registro.tipo}`;
    const existentes = await ctx.llamar(
      'GET',
      `/zones/${zona}/dns_records?name=${encodeURIComponent(registro.nombre)}&type=${registro.tipo}`,
    );
    const deseado = { content: registro.contenido, proxied };
    if (existentes.length > 1) {
      diferencias.push({ donde, esperado: '1 registro', actual: `${existentes.length} registros` });
    }
    const actual = existentes[0];
    const igual =
      actual &&
      String(actual.content).toLowerCase() === String(registro.contenido).toLowerCase() &&
      actual.proxied === proxied;
    if (igual) continue;
    diferencias.push({
      donde,
      esperado: deseado,
      actual: actual ? { content: actual.content, proxied: actual.proxied } : null,
    });
    acciones.push(
      actual
        ? {
            descripcion: `${donde} (actualizar)`,
            ejecutar: () => ctx.llamar('PATCH', `/zones/${zona}/dns_records/${actual.id}`, deseado),
          }
        : {
            descripcion: `${donde} (crear)`,
            ejecutar: () =>
              ctx.llamar('POST', `/zones/${zona}/dns_records`, {
                type: registro.tipo,
                name: registro.nombre,
                ttl: 1,
                ...deseado,
                ...(registro.comentario ? { comment: registro.comentario } : {}),
              }),
          },
    );
  }

  for (const [fase, reglas] of Object.entries(config.rulesets ?? {})) {
    const entrypoint = await ctx.llamar(
      'GET',
      `/zones/${zona}/rulesets/phases/${fase}/entrypoint`,
      undefined,
      {
        permitir404: true,
      },
    );
    const actuales = entrypoint?.rules ?? [];
    const antes = diferencias.length;
    for (const regla of reglas) {
      const actual = actuales.find((r) => r.ref === regla.ref);
      if (!reglaIgual(regla, actual)) {
        const secreta = reglasSecretas.has(`${fase}/${regla.ref}`);
        diferencias.push({
          donde: `regla ${fase}/${regla.ref}`,
          esperado: resumenRegla(regla, secreta),
          actual: resumenRegla(actual, secreta),
        });
      }
    }
    const refs = new Set(reglas.map((r) => r.ref));
    for (const sobrante of actuales.filter((r) => !refs.has(r.ref))) {
      diferencias.push({
        donde: `regla ${fase}/${sobrante.ref ?? sobrante.id}`,
        esperado: null,
        actual: resumenRegla(sobrante, true),
      });
    }
    const ordenDistinto = reglas.some((r, i) => actuales[i]?.ref !== r.ref);
    if (diferencias.length > antes || ordenDistinto) {
      acciones.push({
        descripcion: `fase ${fase} (${reglas.length} reglas)`,
        ejecutar: () =>
          ctx.llamar('PUT', `/zones/${zona}/rulesets/phases/${fase}/entrypoint`, {
            rules: reglas.map(reglaParaApi),
          }),
      });
    }
  }

  return { diferencias, acciones };
}

/** Escribe en Cloudflare solo lo que difiere de borde.json. Devuelve lo que cambió. */
export async function aplicar(ctx, cargada, opciones = {}) {
  const { acciones } = await planificar(ctx, cargada, opciones);
  for (const accion of acciones) {
    await accion.ejecutar();
    ctx.log(`Aplicado: ${accion.descripcion}`);
  }
  if (acciones.length === 0) ctx.log('Sin cambios: la zona ya coincide con borde.json.');
  return acciones.map((a) => a.descripcion);
}

/** Solo lectura: diferencias entre la zona y borde.json. */
export async function verificar(ctx, cargada, opciones = {}) {
  return (await planificar(ctx, cargada, opciones)).diferencias;
}

// --- Regla temporal de la prueba de carga (carga.yml · research R-12 · contrato §4) ---

export const REF_CARGA = 'prueba-carga';
const FASE_CARGA = 'http_request_firewall_custom';
const HOST_CARGA = 'api-staging.impulsov.com';

/**
 * Regla *Skip* de la fase http_ratelimit, solo para api-staging, con la cabecera secreta, desde
 * la IP indicada (la del runner) o con cualquiera de las dos. Producción nunca queda exceptuada.
 * `logging` hace que cada salto aparezca en Security → Events (diagnóstico de T102).
 */
export function reglaCarga({ secreto, ip } = {}) {
  const condiciones = [];
  if (secreto !== undefined && secreto !== '') {
    if (!/^[A-Za-z0-9_-]{32,}$/.test(secreto)) {
      throw new ErrorBorde('SECRETO_CARGA debe tener al menos 32 caracteres de [A-Za-z0-9_-].');
    }
    condiciones.push(`any(http.request.headers["x-prueba-carga"][*] eq "${secreto}")`);
  }
  if (ip) {
    if (!isIP(ip)) throw new ErrorBorde(`--ip no es una IP válida: ${ip}.`);
    condiciones.push(`ip.src eq ${ip}`);
  }
  if (condiciones.length === 0) {
    throw new ErrorBorde('Indica SECRETO_CARGA (al menos 32 caracteres), --ip o ambos.');
  }
  const condicion = condiciones.length === 1 ? condiciones[0] : `(${condiciones.join(' or ')})`;
  return {
    ref: REF_CARGA,
    description: 'Temporal: prueba de carga (carga.yml); se borra al terminar',
    expression: `http.host eq "${HOST_CARGA}" and ${condicion}`,
    action: 'skip',
    action_parameters: { phases: ['http_ratelimit'] },
    logging: { enabled: true },
    enabled: true,
  };
}

async function entrypointCarga(ctx, zona) {
  const entrypoint = await ctx.llamar(
    'GET',
    `/zones/${zona}/rulesets/phases/${FASE_CARGA}/entrypoint`,
    undefined,
    { permitir404: true },
  );
  if (!entrypoint) {
    throw new ErrorBorde(`La zona no tiene la fase ${FASE_CARGA}: aplica antes borde.json.`);
  }
  return entrypoint;
}

/** Crea la regla `prueba-carga` (si ya había una, la reemplaza). Las demás reglas no cambian. */
export async function crearReglaCarga(ctx, nombreZona, opciones) {
  const regla = reglaCarga(opciones);
  const zona = await ctx.idZona(nombreZona);
  const entrypoint = await entrypointCarga(ctx, zona);
  for (const previa of (entrypoint.rules ?? []).filter((r) => r.ref === REF_CARGA)) {
    await ctx.llamar('DELETE', `/zones/${zona}/rulesets/${entrypoint.id}/rules/${previa.id}`);
    ctx.log(`Regla ${REF_CARGA} anterior borrada.`);
  }
  await ctx.llamar('POST', `/zones/${zona}/rulesets/${entrypoint.id}/rules`, regla);
  ctx.log(
    `Regla ${REF_CARGA} creada (${[opciones?.secreto && 'cabecera x-prueba-carga', opciones?.ip && 'IP del runner'].filter(Boolean).join(' o ')}).`,
  );
}

/** Borra la regla `prueba-carga`. Idempotente: devuelve cuántas borró (0 si no había). */
export async function borrarReglaCarga(ctx, nombreZona) {
  const zona = await ctx.idZona(nombreZona);
  const entrypoint = await entrypointCarga(ctx, zona);
  const reglas = (entrypoint.rules ?? []).filter((r) => r.ref === REF_CARGA);
  for (const regla of reglas) {
    await ctx.llamar('DELETE', `/zones/${zona}/rulesets/${entrypoint.id}/rules/${regla.id}`);
  }
  ctx.log(
    reglas.length > 0
      ? `Regla ${REF_CARGA} borrada.`
      : `No había regla ${REF_CARGA}: nada que borrar.`,
  );
  return reglas.length;
}

// --- CLI ---

const USO = `Uso: node infra/cloudflare/borde.mjs <aplicar | --verificar> [--sin-proxy=host1,host2]
  aplicar      escribe en Cloudflare lo que difiere de borde.json (CLOUDFLARE_BORDE_TOKEN)
  --verificar  solo lectura; sale con 1 si hay diferencias (CLOUDFLARE_LECTURA_TOKEN o el anterior)
  regla-carga crear [--ip=<ip>]  regla temporal prueba-carga (CLOUDFLARE_WAF_TOKEN; SECRETO_CARGA y/o --ip)
  regla-carga borrar             la quita (idempotente)`;

function ocultarTodo(texto, valores) {
  let resultado = String(texto);
  for (const valor of valores) if (valor) resultado = resultado.split(valor).join(OCULTO);
  return resultado;
}

const leerBordeJson = () =>
  JSON.parse(readFileSync(new URL('./borde.json', import.meta.url), 'utf8'));

/** Punto de entrada de la CLI. Devuelve el código de salida (0 bien, 1 fallo o diferencias). */
export async function ejecutar(argumentos, dependencias = {}) {
  const env = dependencias.env ?? process.env;
  const log = dependencias.log ?? ((linea) => console.error(linea));
  const leerConfiguracion = dependencias.leerConfiguracion ?? leerBordeJson;

  // Todo lo que se imprime pasa por aquí: se ocultan el token y los valores sustituidos.
  const sensibles = [
    env.CLOUDFLARE_BORDE_TOKEN,
    env.CLOUDFLARE_LECTURA_TOKEN,
    env.CLOUDFLARE_WAF_TOKEN,
    env.SECRETO_CARGA,
  ];
  const decir = (linea) => log(ocultarTodo(linea, sensibles));

  if (argumentos[0] === 'regla-carga') {
    return ejecutarReglaCarga(
      argumentos.slice(1),
      { ...dependencias, env, leerConfiguracion },
      decir,
    );
  }

  const modo = argumentos.find((a) => !a.startsWith('--sin-proxy'));
  const verificando = modo === '--verificar' || modo === 'verificar';
  if (!verificando && modo !== 'aplicar') {
    decir(USO);
    return 1;
  }
  const sinProxy = (argumentos.find((a) => a.startsWith('--sin-proxy=')) ?? '')
    .slice('--sin-proxy='.length)
    .split(',')
    .map((h) => h.trim())
    .filter(Boolean);

  try {
    if (!verificando && !env.CLOUDFLARE_BORDE_TOKEN) {
      throw new ErrorBorde(
        'Falta CLOUDFLARE_BORDE_TOKEN (token de escritura del environment infra).',
      );
    }
    const cargada = cargarConfiguracion(leerConfiguracion(), env);
    sensibles.push(...cargada.secretos);
    const ctx = crearContexto({
      env: verificando ? env : { CLOUDFLARE_BORDE_TOKEN: env.CLOUDFLARE_BORDE_TOKEN },
      fetch: dependencias.fetch ?? globalThis.fetch,
      log: decir,
    });

    if (!verificando) {
      await aplicar(ctx, cargada, { sinProxy });
      return 0;
    }
    const diferencias = await verificar(ctx, cargada, { sinProxy });
    for (const d of diferencias) {
      decir(
        `Diferencia en ${d.donde}: esperado ${JSON.stringify(d.esperado)}, actual ${JSON.stringify(d.actual)}`,
      );
    }
    if (diferencias.length > 0) return 1;
    decir('La zona coincide con borde.json.');
    return 0;
  } catch (error) {
    decir(`✖ ${error instanceof Error ? error.message : String(error)}`);
    return 1;
  }
}

async function ejecutarReglaCarga(argumentos, { env, fetch, leerConfiguracion }, decir) {
  const [accion, ...opciones] = argumentos;
  if (accion !== 'crear' && accion !== 'borrar') {
    decir(USO);
    return 1;
  }
  try {
    const token = env.CLOUDFLARE_WAF_TOKEN || env.CLOUDFLARE_BORDE_TOKEN;
    if (!token) throw new ErrorBorde('Falta CLOUDFLARE_WAF_TOKEN (Zone WAF: Edit).');
    const ctx = crearContexto({
      env: { CLOUDFLARE_BORDE_TOKEN: token, CLOUDFLARE_ZONA_ID: env.CLOUDFLARE_ZONA_ID },
      fetch: fetch ?? globalThis.fetch,
      log: decir,
    });
    const { zona } = leerConfiguracion();
    if (accion === 'borrar') {
      await borrarReglaCarga(ctx, zona);
      return 0;
    }
    const ip = (opciones.find((o) => o.startsWith('--ip=')) ?? '').slice('--ip='.length);
    await crearReglaCarga(ctx, zona, { secreto: env.SECRETO_CARGA, ip: ip || undefined });
    return 0;
  } catch (error) {
    decir(`✖ ${error instanceof Error ? error.message : String(error)}`);
    return 1;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = await ejecutar(process.argv.slice(2));
}
