#!/usr/bin/env node
// Cliente de la API GraphQL de Railway para los workflows de F02 (Node 22, sin dependencias).
// Contrato: specs/002-infra-despliegue/contracts/pipeline-despliegue.md · research R-05 (T007).
//
//   node infra/railway/railway.mjs despertar <url-health>
//   node infra/railway/railway.mjs desplegar <api|worker|respaldo> <imagen@sha256:…>
//   node infra/railway/railway.mjs vigente <servicio>
//   node infra/railway/railway.mjs revertir <servicio> <deploymentId>
//   node infra/railway/railway.mjs verificar
//   node infra/railway/railway.mjs escalar <servicio> <n>
//   node infra/railway/railway.mjs redesplegar <servicio>
//   node infra/railway/railway.mjs variables <servicio> CLAVE=valor…
//   node infra/railway/railway.mjs aplicar <servicio>
//
// Variables: RAILWAY_TOKEN (project token del entorno), RAILWAY_PROJECT_ID,
// RAILWAY_ENVIRONMENT_ID, RAILWAY_SERVICE_API, RAILWAY_SERVICE_WORKER y, solo en producción,
// RAILWAY_SERVICE_RESPALDO. El repositorio y sus logs son públicos: este script nunca imprime
// el token ni datos, solo ids, estados y diferencias de configuración.

import { pathToFileURL } from 'node:url';

export const URL_API = 'https://backboard.railway.com/graphql/v2';

const MINUTO = 60_000;
const LIMITE_DESPLIEGUE_MS = 10 * MINUTO;
const LIMITE_DESPERTAR_MS = 3 * MINUTO;
const INTERVALO_ESTADO_MS = 5_000;
const INTERVALO_DESPERTAR_MS = 10_000;
const MAX_REPLICAS = 6; // plan Hobby

const FALLIDOS = new Set(['FAILED', 'CRASHED', 'REMOVED', 'REMOVING', 'SKIPPED']);

const SERVICIOS = {
  api: 'RAILWAY_SERVICE_API',
  worker: 'RAILWAY_SERVICE_WORKER',
  respaldo: 'RAILWAY_SERVICE_RESPALDO',
};

// `prisma migrate deploy` con reintento si la base aún no responde (P1001, base dormida).
const MIGRACIONES = ['node dist/scripts/migrar.js'];

/** Configuración esperada por entorno (contracts/variables-y-secretos.md §1, §2 y §4). */
export const ESPERADO = {
  production: {
    api: {
      numReplicas: 2,
      healthcheckPath: '/health',
      preDeployCommand: MIGRACIONES,
      startCommand: null,
      sleepApplication: false,
      restartPolicyType: 'ON_FAILURE',
    },
    worker: {
      numReplicas: 1,
      healthcheckPath: '/health',
      preDeployCommand: null,
      startCommand: 'node dist/worker.js',
      sleepApplication: false,
      restartPolicyType: 'ON_FAILURE',
    },
    respaldo: { cronSchedule: '0 8 * * *' },
  },
  staging: {
    api: {
      numReplicas: 1,
      healthcheckPath: '/health',
      preDeployCommand: MIGRACIONES,
      startCommand: null,
      sleepApplication: true,
      restartPolicyType: 'ON_FAILURE',
    },
    worker: {
      numReplicas: 1,
      healthcheckPath: '/health',
      preDeployCommand: null,
      startCommand: 'node dist/worker.js',
      sleepApplication: true,
      restartPolicyType: 'ON_FAILURE',
    },
  },
};

/** Región esperada: US East (R-04). Mientras Railway la devuelva vacía, no se compara (T007). */
const REGION_ESPERADA = /^us-east/;

const Q = {
  tokenEntorno: `query TokenEntorno { projectToken { environmentId } }`,
  cambiarImagen: `mutation CambiarImagen($servicio: String!, $entorno: String!, $input: ServiceInstanceUpdateInput!) {
    serviceInstanceUpdate(serviceId: $servicio, environmentId: $entorno, input: $input)
  }`,
  actualizar: `mutation Actualizar($servicio: String!, $entorno: String!, $input: ServiceInstanceUpdateInput!) {
    serviceInstanceUpdate(serviceId: $servicio, environmentId: $entorno, input: $input)
  }`,
  desplegar: `mutation Desplegar($servicio: String!, $entorno: String!) {
    serviceInstanceDeployV2(serviceId: $servicio, environmentId: $entorno)
  }`,
  estado: `query EstadoDespliegue($id: String!) { deployment(id: $id) { id status } }`,
  vigente: `query DespliegueVigente($input: DeploymentListInput!) {
    deployments(first: 1, input: $input) { edges { node { id status } } }
  }`,
  ultimo: `query UltimoDespliegue($input: DeploymentListInput!) {
    deployments(first: 1, input: $input) { edges { node { id status createdAt } } }
  }`,
  variables: `mutation Variables($input: VariableCollectionUpsertInput!) {
    variableCollectionUpsert(input: $input)
  }`,
  revertir: `mutation Revertir($id: String!) { deploymentRollback(id: $id) }`,
  redesplegar: `mutation Redesplegar($servicio: String!, $entorno: String!) {
    serviceInstanceRedeploy(serviceId: $servicio, environmentId: $entorno)
  }`,
  // `config` es el JSON de configuración del entorno (sin valores de variables). Las réplicas
  // que fija el panel viven en `services.<id>.deploy.multiRegionConfig`, no en `numReplicas`.
  entorno: `query Entorno($id: String!) {
    environment(id: $id) { name config(decryptVariables: false) }
  }`,
  instancia: `query Instancia($servicio: String!, $entorno: String!) {
    serviceInstance(serviceId: $servicio, environmentId: $entorno) {
      numReplicas healthcheckPath preDeployCommand startCommand
      sleepApplication restartPolicyType region cronSchedule
    }
  }`,
};

class ErrorRailway extends Error {}

/**
 * Contexto de ejecución con dependencias inyectables (las pruebas simulan `fetch` y el reloj).
 * `log` escribe el progreso (stderr); el resultado de cada comando se imprime aparte (stdout).
 */
export function crearContexto({
  env = process.env,
  fetch = globalThis.fetch,
  esperar = (ms) => new Promise((resolver) => setTimeout(resolver, ms)),
  ahora = () => Date.now(),
  log = (linea) => console.error(linea),
} = {}) {
  const token = env.RAILWAY_TOKEN ?? '';

  async function gql(query, variables = {}) {
    if (!token) throw new ErrorRailway('Falta RAILWAY_TOKEN (project token del entorno).');
    const respuesta = await fetch(URL_API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Project-Access-Token': token },
      body: JSON.stringify({ query, variables }),
    });
    if (!respuesta.ok) {
      throw new ErrorRailway(`La API de Railway respondió HTTP ${respuesta.status}.`);
    }
    const cuerpo = await respuesta.json();
    if (cuerpo.errors?.length) {
      const mensajes = cuerpo.errors.map((e) => e.message).join('; ');
      throw new ErrorRailway(`Error de la API de Railway: ${mensajes}`);
    }
    return cuerpo.data;
  }

  function servicio(nombre) {
    const variable = SERVICIOS[nombre];
    if (!variable) {
      throw new ErrorRailway(
        `Servicio desconocido "${nombre}"; usa ${Object.keys(SERVICIOS).join(', ')}.`,
      );
    }
    const id = env[variable];
    if (!id) throw new ErrorRailway(`Falta ${variable} (id del servicio ${nombre}).`);
    return id;
  }

  function entorno() {
    const id = env.RAILWAY_ENVIRONMENT_ID;
    if (!id) throw new ErrorRailway('Falta RAILWAY_ENVIRONMENT_ID.');
    return id;
  }

  return { env, token, fetch, esperar, ahora, log, gql, servicio, entorno };
}

/** Quita el token de cualquier texto antes de mostrarlo. */
function ocultar(texto, token) {
  return token ? String(texto).split(token).join('[oculto]') : String(texto);
}

/** Antes de escribir: el token debe pertenecer al entorno indicado (evita tocar producción por error). */
async function comprobarEntorno(ctx) {
  const datos = await ctx.gql(Q.tokenEntorno);
  const delToken = datos.projectToken?.environmentId;
  if (delToken !== ctx.entorno()) {
    throw new ErrorRailway(
      'El token no pertenece al entorno de RAILWAY_ENVIRONMENT_ID: revisa los secretos del GitHub Environment.',
    );
  }
}

async function esperarDespliegue(ctx, id, etiqueta) {
  const inicio = ctx.ahora();
  let anterior;
  while (ctx.ahora() - inicio < LIMITE_DESPLIEGUE_MS) {
    const { deployment } = await ctx.gql(Q.estado, { id });
    const estado = deployment?.status;
    if (estado !== anterior) ctx.log(`${etiqueta}: ${estado}`);
    anterior = estado;
    if (estado === 'SUCCESS') return;
    if (FALLIDOS.has(estado)) throw new ErrorRailway(`${etiqueta} terminó en ${estado}.`);
    await ctx.esperar(INTERVALO_ESTADO_MS);
  }
  throw new ErrorRailway(`${etiqueta}: tiempo agotado (${LIMITE_DESPLIEGUE_MS / MINUTO} min).`);
}

/**
 * Comando previo que viaja con la imagen, por servicio (igual en los dos entornos). Se envía en
 * la misma actualización que la imagen porque el comando depende de lo que trae la imagen
 * (`dist/scripts/migrar.js`): cambiarlo antes, en el panel, redesplegaría la imagen anterior con
 * un comando que no existe en ella.
 */
const PREVIO_CON_IMAGEN = { api: MIGRACIONES };

/** Cambia la imagen del servicio en el entorno, despliega y espera `SUCCESS`. Devuelve el id. */
export async function desplegar(ctx, nombre, imagen) {
  if (!/^[\w.\-/:]+@sha256:[a-f0-9]{64}$/.test(imagen ?? '')) {
    throw new ErrorRailway(
      'La imagen debe ir fijada por digest: <registro>/<imagen>@sha256:<64 hex>.',
    );
  }
  const servicio = ctx.servicio(nombre);
  const entorno = ctx.entorno();
  await ctx.gql(Q.cambiarImagen, {
    servicio,
    entorno,
    input: {
      source: { image: imagen },
      ...(PREVIO_CON_IMAGEN[nombre] && { preDeployCommand: PREVIO_CON_IMAGEN[nombre] }),
    },
  });
  const { serviceInstanceDeployV2: id } = await ctx.gql(Q.desplegar, { servicio, entorno });
  if (!id) throw new ErrorRailway(`Railway no devolvió el id del despliegue de ${nombre}.`);
  ctx.log(`${nombre}: despliegue ${id} creado`);
  await esperarDespliegue(ctx, id, `${nombre} (${id})`);
  return id;
}

/** Id del último despliegue sano del servicio (`SUCCESS`, o `SLEEPING` en staging); '' si no hay. */
export async function vigente(ctx, nombre) {
  const datos = await ctx.gql(Q.vigente, {
    input: {
      serviceId: ctx.servicio(nombre),
      environmentId: ctx.entorno(),
      status: { in: ['SUCCESS', 'SLEEPING'] },
    },
  });
  return datos.deployments?.edges?.[0]?.node?.id ?? '';
}

async function ultimo(ctx, servicio, entorno) {
  const datos = await ctx.gql(Q.ultimo, { input: { serviceId: servicio, environmentId: entorno } });
  return datos.deployments?.edges?.[0]?.node;
}

/**
 * Vuelve al despliegue `deploymentId` (su imagen y sus variables) con `deploymentRollback`, que
 * solo devuelve un booleano (T007): el despliegue nuevo se busca como el último del servicio y se
 * espera hasta `SUCCESS`. Devuelve su id.
 */
export async function revertir(ctx, nombre, deploymentId) {
  if (!deploymentId) throw new ErrorRailway('Falta el id del despliegue al que volver.');
  const servicio = ctx.servicio(nombre);
  const entorno = ctx.entorno();
  const antes = await ultimo(ctx, servicio, entorno);

  const { deploymentRollback: aceptado } = await ctx.gql(Q.revertir, { id: deploymentId });
  if (!aceptado) throw new ErrorRailway(`Railway no aceptó revertir ${nombre} a ${deploymentId}.`);
  ctx.log(`${nombre}: reversión a ${deploymentId} solicitada`);

  const inicio = ctx.ahora();
  let anterior;
  while (ctx.ahora() - inicio < LIMITE_DESPLIEGUE_MS) {
    const nodo = await ultimo(ctx, servicio, entorno);
    if (nodo && nodo.id !== antes?.id) {
      if (nodo.status !== anterior) ctx.log(`${nombre} (${nodo.id}): ${nodo.status}`);
      anterior = nodo.status;
      if (nodo.status === 'SUCCESS') return nodo.id;
      if (FALLIDOS.has(nodo.status)) {
        throw new ErrorRailway(`La reversión de ${nombre} terminó en ${nodo.status}.`);
      }
    }
    await ctx.esperar(INTERVALO_ESTADO_MS);
  }
  throw new ErrorRailway(
    `Reversión de ${nombre}: tiempo agotado (${LIMITE_DESPLIEGUE_MS / MINUTO} min).`,
  );
}

/**
 * Despierta staging: `GET` a la URL de salud cada 10 s hasta un 200, durante 3 min como máximo.
 * El 502 del arranque en frío y los errores de red se toleran.
 */
export async function despertar(ctx, url) {
  if (!/^https?:\/\//.test(url ?? ''))
    throw new ErrorRailway('Indica la URL de salud (https://…/health).');
  const inicio = ctx.ahora();
  for (;;) {
    let codigo = 'sin respuesta';
    try {
      const respuesta = await ctx.fetch(url, {
        method: 'GET',
        headers: { 'Cache-Control': 'no-cache' },
      });
      codigo = respuesta.status;
      if (respuesta.status === 200) {
        ctx.log(`Despierto: ${url} respondió 200`);
        return;
      }
    } catch {
      // Arranque en frío: la conexión puede fallar hasta que la réplica escucha.
    }
    if (ctx.ahora() - inicio + INTERVALO_DESPERTAR_MS > LIMITE_DESPERTAR_MS) {
      throw new ErrorRailway(
        `${url} no respondió 200 en 3 min: tiempo agotado (último: ${codigo}).`,
      );
    }
    ctx.log(`Esperando a ${url} (${codigo})…`);
    await ctx.esperar(INTERVALO_DESPERTAR_MS);
  }
}

/** `deploy` del servicio en el JSON de configuración del entorno ({} si no está). */
function despliegueEnConfig(environment, servicio) {
  return environment?.config?.services?.[servicio]?.deploy ?? {};
}

/** Regiones con réplicas de `multiRegionConfig` ([] si el servicio no lo usa). */
function regionesMulti(deploy) {
  const multi = deploy.multiRegionConfig;
  return multi && typeof multi === 'object' ? Object.keys(multi) : [];
}

/**
 * Cambia el número de réplicas (prueba de carga). Si el servicio tiene `multiRegionConfig`
 * (lo que escribe el panel, T031), se escribe ahí, en su única región; si no, `numReplicas`.
 */
export async function escalar(ctx, nombre, n) {
  const replicas = Number(n);
  if (!Number.isInteger(replicas) || replicas < 1 || replicas > MAX_REPLICAS) {
    throw new ErrorRailway(`El número de réplicas debe estar entre 1 y ${MAX_REPLICAS}.`);
  }
  const servicio = ctx.servicio(nombre);
  const entorno = ctx.entorno();
  const { environment } = await ctx.gql(Q.entorno, { id: entorno });
  const regiones = regionesMulti(despliegueEnConfig(environment, servicio));
  if (regiones.length > 1) {
    throw new ErrorRailway(
      `${nombre} tiene réplicas en ${regiones.length} regiones; se espera una sola (R-04).`,
    );
  }
  const input =
    regiones.length === 1
      ? { multiRegionConfig: { [regiones[0]]: { numReplicas: replicas } } }
      : { numReplicas: replicas };
  await ctx.gql(Q.actualizar, { servicio, entorno, input });
  ctx.log(`${nombre}: ${replicas} réplica(s)`);
}

/** Valores del perfil `loadtest` de F01: solo se aceptan en el entorno staging. */
const SOLO_EN_STAGING = { NODE_ENV: 'loadtest', LOGIN_LOCK_DISABLED: 'true' };

/**
 * Cambia variables del servicio sin desplegar (`skipDeploys`), para aplicarlas todas juntas con
 * `aplicar` en un solo despliegue (prueba de carga). Solo se imprimen las claves, nunca los
 * valores. El perfil `loadtest` se rechaza fuera de staging.
 */
export async function cambiarVariables(ctx, nombre, pares = []) {
  if (pares.length === 0) throw new ErrorRailway('Indica al menos una variable CLAVE=valor.');
  const nuevas = {};
  for (const par of pares) {
    const i = par.indexOf('=');
    const clave = i > 0 ? par.slice(0, i) : '';
    if (!/^[A-Z][A-Z0-9_]*$/.test(clave)) {
      throw new ErrorRailway(
        `Variable mal escrita (se espera CLAVE=valor): ${clave || '(vacía)'}.`,
      );
    }
    nuevas[clave] = par.slice(i + 1);
  }
  const proyecto = ctx.env.RAILWAY_PROJECT_ID;
  if (!proyecto) throw new ErrorRailway('Falta RAILWAY_PROJECT_ID.');
  const servicio = ctx.servicio(nombre);
  const entorno = ctx.entorno();
  const { environment } = await ctx.gql(Q.entorno, { id: entorno });
  const perfilCarga = Object.entries(nuevas).filter(([k, v]) => SOLO_EN_STAGING[k] === v);
  if (perfilCarga.length > 0 && environment?.name !== 'staging') {
    throw new ErrorRailway(
      `${perfilCarga.map(([k]) => k).join(', ')}: el perfil loadtest solo se aplica en staging (entorno "${environment?.name}").`,
    );
  }
  const datos = await ctx.gql(Q.variables, {
    input: {
      projectId: proyecto,
      environmentId: entorno,
      serviceId: servicio,
      variables: nuevas,
      skipDeploys: true,
    },
  });
  if (datos?.variableCollectionUpsert === false) {
    throw new ErrorRailway(`Railway no aceptó las variables de ${nombre}.`);
  }
  ctx.log(`${nombre}: ${Object.keys(nuevas).join(', ')} (pendiente de aplicar)`);
}

/**
 * Despliega el servicio con su configuración actual (misma imagen, variables y réplicas nuevas)
 * y espera `SUCCESS`. Devuelve el id del despliegue.
 */
export async function aplicarConfiguracion(ctx, nombre) {
  const servicio = ctx.servicio(nombre);
  const entorno = ctx.entorno();
  const { serviceInstanceDeployV2: id } = await ctx.gql(Q.desplegar, { servicio, entorno });
  if (!id) throw new ErrorRailway(`Railway no devolvió el id del despliegue de ${nombre}.`);
  ctx.log(`${nombre}: despliegue ${id} con la configuración actual`);
  await esperarDespliegue(ctx, id, `${nombre} (${id})`);
  return id;
}

/**
 * Vuelve a desplegar el despliegue vigente del servicio (misma imagen y variables). Lo usa
 * `despertar-staging.yml` para levantar el worker de staging tras su salida por inactividad.
 */
export async function redesplegar(ctx, nombre) {
  const { serviceInstanceRedeploy: aceptado } = await ctx.gql(Q.redesplegar, {
    servicio: ctx.servicio(nombre),
    entorno: ctx.entorno(),
  });
  if (!aceptado) throw new ErrorRailway(`Railway no aceptó redesplegar ${nombre}.`);
  ctx.log(`${nombre}: redespliegue solicitado`);
}

/**
 * Valores efectivos de un servicio (T031):
 * - réplicas: la suma de `multiRegionConfig` del JSON de configuración del entorno, que es donde
 *   las guarda el panel (`serviceInstance.numReplicas` queda en null); si no lo hay,
 *   `deploy.numReplicas`, luego `serviceInstance.numReplicas` y por último 1, el valor por
 *   defecto de Railway;
 * - región: la de `serviceInstance` o, si viene vacía, las claves de `multiRegionConfig`.
 */
function efectivos(instancia, deploy) {
  const regiones = regionesMulti(deploy);
  const replicasMulti = regiones.reduce(
    (total, region) => total + (Number(deploy.multiRegionConfig[region]?.numReplicas) || 0),
    0,
  );
  return {
    ...instancia,
    numReplicas:
      regiones.length > 0 ? replicasMulti : (deploy.numReplicas ?? instancia.numReplicas ?? 1),
    regiones: instancia.region ? [instancia.region] : regiones,
  };
}

const normalizar = (valor) => (Array.isArray(valor) && valor.length === 0 ? null : (valor ?? null));
const iguales = (a, b) => JSON.stringify(normalizar(a)) === JSON.stringify(normalizar(b));

/** Compara la configuración de cada servicio con la esperada para el entorno. */
export async function verificar(ctx) {
  const entorno = ctx.entorno();
  const { environment } = await ctx.gql(Q.entorno, { id: entorno });
  const nombreEntorno = environment?.name;
  const esperado = ESPERADO[nombreEntorno];
  if (!esperado) {
    throw new ErrorRailway(
      `Entorno de Railway desconocido "${nombreEntorno}": se esperaba production o staging.`,
    );
  }

  const diferencias = [];
  for (const [nombre, campos] of Object.entries(esperado)) {
    if (nombre === 'respaldo' && !ctx.env.RAILWAY_SERVICE_RESPALDO) continue;
    const { serviceInstance: instancia } = await ctx.gql(Q.instancia, {
      servicio: ctx.servicio(nombre),
      entorno,
    });
    if (!instancia) {
      diferencias.push({ servicio: nombre, campo: 'existe', esperado: true, actual: false });
      continue;
    }
    const efectivo = efectivos(instancia, despliegueEnConfig(environment, ctx.servicio(nombre)));
    for (const [campo, valor] of Object.entries(campos)) {
      if (!iguales(efectivo[campo], valor)) {
        diferencias.push({
          servicio: nombre,
          campo,
          esperado: valor,
          actual: normalizar(efectivo[campo]),
        });
      }
    }
    const fueraDeRegion = efectivo.regiones.filter((r) => !REGION_ESPERADA.test(r));
    if (fueraDeRegion.length > 0) {
      diferencias.push({
        servicio: nombre,
        campo: 'region',
        esperado: 'us-east*',
        actual: fueraDeRegion.join(', '),
      });
    }
  }
  return diferencias;
}

const USO = `Uso: node infra/railway/railway.mjs <comando>
  despertar <url-health>                  GET con reintentos hasta 200 (3 min)
  desplegar <servicio> <imagen@sha256:…>  cambia la imagen (y el comando previo de api), despliega y espera SUCCESS (10 min)
  vigente <servicio>                      imprime el id del último despliegue sano
  revertir <servicio> <deploymentId>      vuelve a ese despliegue y espera SUCCESS
  verificar                               compara la configuración con la esperada del entorno
  escalar <servicio> <n>                  cambia el número de réplicas
  redesplegar <servicio>                  vuelve a desplegar la versión vigente (despertar el worker)
  variables <servicio> CLAVE=valor…       cambia variables sin desplegar (prueba de carga)
  aplicar <servicio>                      despliega con la configuración actual y espera SUCCESS
Servicios: api, worker, respaldo.`;

/** Punto de entrada de la CLI. Devuelve el código de salida (0 bien, 1 fallo). */
export async function ejecutar(argumentos, dependencias = {}) {
  const imprimir = dependencias.imprimir ?? ((linea) => console.log(linea));
  const ctx = crearContexto(dependencias);
  const [comando, ...resto] = argumentos;
  try {
    switch (comando) {
      case 'despertar':
        await despertar(ctx, resto[0]);
        break;
      case 'desplegar':
        await comprobarEntorno(ctx);
        imprimir(await desplegar(ctx, resto[0], resto[1]));
        break;
      case 'vigente':
        imprimir(await vigente(ctx, resto[0]));
        break;
      case 'revertir':
        await comprobarEntorno(ctx);
        imprimir(await revertir(ctx, resto[0], resto[1]));
        break;
      case 'verificar': {
        const diferencias = await verificar(ctx);
        for (const d of diferencias) {
          ctx.log(
            `Diferencia en ${d.servicio}.${d.campo}: esperado ${JSON.stringify(d.esperado)}, actual ${JSON.stringify(d.actual)}`,
          );
        }
        if (diferencias.length > 0) return 1;
        ctx.log('Configuración de Railway conforme.');
        break;
      }
      case 'escalar':
        await comprobarEntorno(ctx);
        await escalar(ctx, resto[0], resto[1]);
        break;
      case 'redesplegar':
        await comprobarEntorno(ctx);
        await redesplegar(ctx, resto[0]);
        break;
      case 'variables':
        await comprobarEntorno(ctx);
        await cambiarVariables(ctx, resto[0], resto.slice(1));
        break;
      case 'aplicar':
        await comprobarEntorno(ctx);
        imprimir(await aplicarConfiguracion(ctx, resto[0]));
        break;
      default:
        ctx.log(USO);
        return 1;
    }
    return 0;
  } catch (error) {
    const mensaje = error instanceof Error ? error.message : String(error);
    ctx.log(`✖ ${ocultar(mensaje, ctx.token)}`);
    return 1;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = await ejecutar(process.argv.slice(2));
}
