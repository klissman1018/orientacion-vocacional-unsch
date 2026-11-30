#!/usr/bin/env node
// Diagnóstico temporal de réplicas de `api` (se ejecuta en T031; se borra al cerrar la duda).
//
//   node --env-file=<archivo.env> infra/railway/replicas-diagnostico.mjs
//
// Contexto: tras T023, `railway.mjs verificar` en production informó `api.numReplicas`
// esperado 2, actual 1, aunque el panel muestra 2 réplicas en US East (aplicado como
// "Num Replicas us-east4: 1 → 2") y no hay cambios pendientes. Hipótesis: el panel guarda
// las réplicas en `multiRegionConfig` y deja `serviceInstance.numReplicas` en null.
//
// Usa las mismas variables que railway.mjs (RAILWAY_TOKEN, RAILWAY_ENVIRONMENT_ID,
// RAILWAY_SERVICE_API). Imprime SOLO números de réplicas, región, el conteo de cambios sin
// aplicar y los nombres de las claves de `deploy`: nunca variables (decryptVariables: false).

const env = process.env;

async function gql(query, variables = {}) {
  const respuesta = await fetch('https://backboard.railway.com/graphql/v2', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Project-Access-Token': env.RAILWAY_TOKEN ?? '',
    },
    body: JSON.stringify({ query, variables }),
  });
  const cuerpo = await respuesta.json();
  if (cuerpo.errors?.length) throw new Error(cuerpo.errors.map((e) => e.message).join('; '));
  return cuerpo.data;
}

const ids = { servicio: env.RAILWAY_SERVICE_API, entorno: env.RAILWAY_ENVIRONMENT_ID };

const a = await gql(
  `query ($servicio: String!, $entorno: String!) {
    serviceInstance(serviceId: $servicio, environmentId: $entorno) { numReplicas region }
    environment(id: $entorno) { name unmergedChangesCount }
  }`,
  ids,
);
console.log(
  'entorno:',
  a.environment.name,
  '| cambios sin aplicar:',
  a.environment.unmergedChangesCount,
);
console.log(
  'serviceInstance.numReplicas:',
  a.serviceInstance.numReplicas,
  '| region:',
  a.serviceInstance.region,
);

try {
  const b = await gql(
    `query ($entorno: String!) { environment(id: $entorno) { config(decryptVariables: false) } }`,
    { entorno: ids.entorno },
  );
  const deploy = b.environment.config?.services?.[ids.servicio]?.deploy ?? {};
  console.log('config.deploy.numReplicas:', deploy.numReplicas ?? null);
  console.log('config.deploy.multiRegionConfig:', JSON.stringify(deploy.multiRegionConfig ?? null));
  console.log('claves de deploy (sin valores):', Object.keys(deploy).join(', '));
} catch (error) {
  console.log('config no legible como JSON:', error.message);
}
