// Pruebas de railway.mjs con la API de Railway simulada (node --test, sin red).
// Contrato: specs/002-infra-despliegue/contracts/pipeline-despliegue.md (railway.mjs).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ESPERADO,
  aplicarConfiguracion,
  cambiarVariables,
  crearContexto,
  desplegar,
  despertar,
  ejecutar,
  escalar,
  redesplegar,
  revertir,
  verificar,
  vigente,
} from './railway.mjs';

const TOKEN = 'token-secreto-de-pruebas-0123456789';
const ENTORNO = 'env-staging';
const IMAGEN = `ghcr.io/equipo/impulsov-api@sha256:${'a'.repeat(64)}`;

const ENV = {
  RAILWAY_TOKEN: TOKEN,
  RAILWAY_PROJECT_ID: 'proyecto-1',
  RAILWAY_ENVIRONMENT_ID: ENTORNO,
  RAILWAY_SERVICE_API: 'srv-api',
  RAILWAY_SERVICE_WORKER: 'srv-worker',
};

/**
 * API GraphQL simulada: `responder(operacion, variables)` devuelve `data`, o lanza un objeto
 * `{ errores }` para simular un error GraphQL dentro de un HTTP 200.
 */
function apiSimulada(responder) {
  const llamadas = [];
  const fetchSimulado = async (url, opciones) => {
    const cuerpo = JSON.parse(opciones.body);
    const operacion = /(?:query|mutation)\s+(\w+)/.exec(cuerpo.query)?.[1] ?? 'anonima';
    llamadas.push({ url, operacion, variables: cuerpo.variables, cabeceras: opciones.headers });
    try {
      const data = await responder(operacion, cuerpo.variables ?? {});
      return new Response(JSON.stringify({ data }), { status: 200 });
    } catch (error) {
      if (error?.errores) {
        return new Response(JSON.stringify({ data: null, errors: error.errores }), { status: 200 });
      }
      throw error;
    }
  };
  return { fetchSimulado, llamadas };
}

/** Contexto con reloj falso: `esperar` avanza el tiempo sin dormir. */
function contexto(responder, extra = {}) {
  const { fetchSimulado, llamadas } = apiSimulada(responder);
  let ahora = 0;
  const salida = [];
  const ctx = crearContexto({
    env: ENV,
    fetch: fetchSimulado,
    esperar: async (ms) => {
      ahora += ms;
    },
    ahora: () => ahora,
    log: (linea) => salida.push(linea),
    ...extra,
  });
  return { ctx, llamadas, salida, tiempo: () => ahora };
}

const secuencia = (...estados) => {
  let i = 0;
  return () => estados[Math.min(i++, estados.length - 1)];
};

describe('desplegar', () => {
  it('cambia la imagen, despliega y espera hasta SUCCESS', async () => {
    const estado = secuencia('QUEUED', 'DEPLOYING', 'SUCCESS');
    const { ctx, llamadas } = contexto((op) => {
      if (op === 'CambiarImagen') return { serviceInstanceUpdate: true };
      if (op === 'Desplegar') return { serviceInstanceDeployV2: 'dep-nuevo' };
      if (op === 'EstadoDespliegue') return { deployment: { id: 'dep-nuevo', status: estado() } };
      throw new Error(`operación inesperada ${op}`);
    });
    assert.equal(await desplegar(ctx, 'api', IMAGEN), 'dep-nuevo');
    const cambio = llamadas.find((l) => l.operacion === 'CambiarImagen');
    assert.deepEqual(cambio.variables, {
      servicio: 'srv-api',
      entorno: ENTORNO,
      input: { source: { image: IMAGEN }, preDeployCommand: ['node dist/scripts/migrar.js'] },
    });
    assert.equal(llamadas.filter((l) => l.operacion === 'EstadoDespliegue').length, 3);
  });

  it('en el worker solo cambia la imagen (sin comando previo)', async () => {
    const { ctx, llamadas } = contexto((op) => {
      if (op === 'CambiarImagen') return { serviceInstanceUpdate: true };
      if (op === 'Desplegar') return { serviceInstanceDeployV2: 'dep-w' };
      return { deployment: { id: 'dep-w', status: 'SUCCESS' } };
    });
    await desplegar(ctx, 'worker', IMAGEN);
    const cambio = llamadas.find((l) => l.operacion === 'CambiarImagen');
    assert.deepEqual(cambio.variables.input, { source: { image: IMAGEN } });
  });

  for (const final of ['FAILED', 'CRASHED', 'REMOVED']) {
    it(`falla con ${final}`, async () => {
      const { ctx } = contexto((op) => {
        if (op === 'CambiarImagen') return { serviceInstanceUpdate: true };
        if (op === 'Desplegar') return { serviceInstanceDeployV2: 'dep-x' };
        return { deployment: { id: 'dep-x', status: final } };
      });
      await assert.rejects(desplegar(ctx, 'api', IMAGEN), new RegExp(final));
    });
  }

  it('falla al agotarse el tiempo (10 min)', async () => {
    const { ctx, tiempo } = contexto((op) => {
      if (op === 'CambiarImagen') return { serviceInstanceUpdate: true };
      if (op === 'Desplegar') return { serviceInstanceDeployV2: 'dep-lento' };
      return { deployment: { id: 'dep-lento', status: 'DEPLOYING' } };
    });
    await assert.rejects(desplegar(ctx, 'api', IMAGEN), /tiempo/i);
    assert.ok(tiempo() >= 10 * 60_000);
  });

  it('exige una imagen fijada por digest', async () => {
    const { ctx, llamadas } = contexto(() => ({}));
    await assert.rejects(desplegar(ctx, 'api', 'ghcr.io/equipo/impulsov-api:main'), /digest/);
    assert.equal(llamadas.length, 0);
  });

  it('rechaza un servicio desconocido', async () => {
    const { ctx } = contexto(() => ({}));
    await assert.rejects(desplegar(ctx, 'base', IMAGEN), /servicio/i);
  });
});

describe('vigente', () => {
  it('devuelve el último despliegue SUCCESS (o SLEEPING en staging)', async () => {
    const { ctx, llamadas } = contexto(() => ({
      deployments: { edges: [{ node: { id: 'dep-activo', status: 'SUCCESS' } }] },
    }));
    assert.equal(await vigente(ctx, 'worker'), 'dep-activo');
    assert.deepEqual(llamadas[0].variables.input, {
      serviceId: 'srv-worker',
      environmentId: ENTORNO,
      status: { in: ['SUCCESS', 'SLEEPING'] },
    });
  });

  it('sin despliegues devuelve una cadena vacía', async () => {
    const { ctx } = contexto(() => ({ deployments: { edges: [] } }));
    assert.equal(await vigente(ctx, 'api'), '');
  });
});

describe('revertir', () => {
  it('llama a deploymentRollback y espera SUCCESS del despliegue nuevo', async () => {
    let revertido = false;
    const estado = secuencia('DEPLOYING', 'SUCCESS');
    const { ctx, llamadas } = contexto((op, v) => {
      if (op === 'UltimoDespliegue') {
        return {
          deployments: {
            edges: revertido
              ? [
                  {
                    node: {
                      id: 'dep-rollback',
                      status: estado(),
                      createdAt: '2026-11-29T00:00:01Z',
                    },
                  },
                ]
              : [
                  {
                    node: { id: 'dep-malo', status: 'SUCCESS', createdAt: '2026-11-29T00:00:00Z' },
                  },
                ],
          },
        };
      }
      if (op === 'Revertir') {
        assert.equal(v.id, 'dep-previo');
        revertido = true;
        return { deploymentRollback: true };
      }
      throw new Error(`operación inesperada ${op}`);
    });
    assert.equal(await revertir(ctx, 'api', 'dep-previo'), 'dep-rollback');
    assert.ok(llamadas.some((l) => l.operacion === 'Revertir'));
  });

  it('falla si Railway rechaza la reversión', async () => {
    const { ctx } = contexto((op) => {
      if (op === 'UltimoDespliegue') return { deployments: { edges: [] } };
      return { deploymentRollback: false };
    });
    await assert.rejects(revertir(ctx, 'api', 'dep-previo'), /revert/i);
  });

  it('falla si el despliegue revertido termina en CRASHED', async () => {
    let revertido = false;
    const { ctx } = contexto((op) => {
      if (op === 'Revertir') {
        revertido = true;
        return { deploymentRollback: true };
      }
      return {
        deployments: {
          edges: [
            {
              node: {
                id: revertido ? 'dep-r' : 'dep-malo',
                status: revertido ? 'CRASHED' : 'SUCCESS',
              },
            },
          ],
        },
      };
    });
    await assert.rejects(revertir(ctx, 'worker', 'dep-previo'), /CRASHED/);
  });
});

describe('despertar', () => {
  it('reintenta los 502 de arranque en frío hasta recibir 200', async () => {
    const codigos = [502, 502, 503, 200];
    const urls = [];
    const { ctx, tiempo } = contexto(() => ({}), {
      fetch: async (url) => {
        urls.push(url);
        return new Response('{}', { status: codigos.shift() });
      },
    });
    await despertar(ctx, 'https://api-staging.impulsov.com/health');
    assert.equal(urls.length, 4);
    assert.equal(tiempo(), 30_000);
  });

  it('falla tras 3 minutos sin 200', async () => {
    const { ctx } = contexto(() => ({}), {
      fetch: async () => new Response('', { status: 502 }),
    });
    await assert.rejects(despertar(ctx, 'https://api-staging.impulsov.com/health'), /tiempo/i);
  });

  it('tolera errores de red mientras arranca', async () => {
    let intentos = 0;
    const { ctx } = contexto(() => ({}), {
      fetch: async () => {
        intentos += 1;
        if (intentos < 3) throw new TypeError('fetch failed');
        return new Response('{}', { status: 200 });
      },
    });
    await despertar(ctx, 'https://api-staging.impulsov.com/health');
    assert.equal(intentos, 3);
  });
});

describe('escalar', () => {
  /** Responde `Entorno` con el `deploy` dado para srv-api, y acepta la actualización. */
  const conDeploy = (deploy) => (op) => {
    if (op === 'Entorno') {
      return { environment: { name: 'staging', config: { services: { 'srv-api': { deploy } } } } };
    }
    if (op === 'Actualizar') return { serviceInstanceUpdate: true };
    throw new Error(`operación inesperada ${op}`);
  };
  const actualizacion = (llamadas) => llamadas.find((l) => l.operacion === 'Actualizar');

  it('sin multiRegionConfig cambia numReplicas', async () => {
    const { ctx, llamadas } = contexto(conDeploy({}));
    await escalar(ctx, 'api', 2);
    assert.deepEqual(actualizacion(llamadas).variables, {
      servicio: 'srv-api',
      entorno: ENTORNO,
      input: { numReplicas: 2 },
    });
  });

  it('con multiRegionConfig escribe las réplicas en su región (T031)', async () => {
    const { ctx, llamadas } = contexto(
      conDeploy({ multiRegionConfig: { 'us-east4-eqdc4a': { numReplicas: 1 } } }),
    );
    await escalar(ctx, 'api', 2);
    assert.deepEqual(actualizacion(llamadas).variables.input, {
      multiRegionConfig: { 'us-east4-eqdc4a': { numReplicas: 2 } },
    });
  });

  it('se niega si hay réplicas en más de una región', async () => {
    const { ctx, llamadas } = contexto(
      conDeploy({
        multiRegionConfig: {
          'us-east4-eqdc4a': { numReplicas: 1 },
          'europe-west4-drams3a': { numReplicas: 1 },
        },
      }),
    );
    await assert.rejects(escalar(ctx, 'api', 2), /regiones/);
    assert.equal(actualizacion(llamadas), undefined);
  });

  it('rechaza un número fuera de 1–6 (límite de Hobby)', async () => {
    const { ctx } = contexto(() => ({}));
    await assert.rejects(escalar(ctx, 'api', 0), /réplicas/);
    await assert.rejects(escalar(ctx, 'api', 7), /réplicas/);
  });
});

describe('redesplegar', () => {
  it('llama a serviceInstanceRedeploy del servicio en el entorno', async () => {
    const { ctx, llamadas } = contexto(() => ({ serviceInstanceRedeploy: true }));
    await redesplegar(ctx, 'worker');
    assert.equal(llamadas[0].operacion, 'Redesplegar');
    assert.deepEqual(llamadas[0].variables, { servicio: 'srv-worker', entorno: ENTORNO });
  });

  it('falla si Railway no lo acepta', async () => {
    const { ctx } = contexto(() => ({ serviceInstanceRedeploy: false }));
    await assert.rejects(redesplegar(ctx, 'worker'), /redesplegar/);
  });
});

describe('verificar', () => {
  const instancia = (extra = {}) => ({
    numReplicas: 1,
    healthcheckPath: '/health',
    preDeployCommand: ['node dist/scripts/migrar.js'],
    startCommand: null,
    sleepApplication: true,
    restartPolicyType: 'ON_FAILURE',
    region: null,
    ...extra,
  });

  function responderVerificar(nombreEntorno, porServicio) {
    return (op, v) => {
      if (op === 'Entorno') return { environment: { name: nombreEntorno } };
      if (op === 'Instancia') return { serviceInstance: porServicio[v.servicio] };
      throw new Error(`operación inesperada ${op}`);
    };
  }

  it('sin diferencias devuelve una lista vacía', async () => {
    const { ctx } = contexto(
      responderVerificar('staging', {
        'srv-api': instancia(),
        'srv-worker': instancia({ preDeployCommand: null, startCommand: 'node dist/worker.js' }),
      }),
    );
    assert.deepEqual(await verificar(ctx), []);
  });

  it('informa cada diferencia con servicio, campo, esperado y actual', async () => {
    const { ctx } = contexto(
      responderVerificar('production', {
        'srv-api': instancia({ numReplicas: 1, sleepApplication: false }),
        'srv-worker': instancia({
          preDeployCommand: null,
          startCommand: 'node dist/main.js',
          sleepApplication: false,
          region: 'europe-west4',
        }),
      }),
    );
    const diferencias = await verificar(ctx);
    assert.deepEqual(diferencias.map((d) => `${d.servicio}.${d.campo}`).sort(), [
      'api.numReplicas',
      'worker.region',
      'worker.startCommand',
    ]);
    const replicas = diferencias.find((d) => d.campo === 'numReplicas');
    assert.equal(replicas.esperado, 2);
    assert.equal(replicas.actual, 1);
  });

  it('no informa la región mientras Railway la devuelva vacía (T007)', async () => {
    const { ctx } = contexto(
      responderVerificar('staging', {
        'srv-api': instancia({ region: null }),
        'srv-worker': instancia({ preDeployCommand: null, startCommand: 'node dist/worker.js' }),
      }),
    );
    assert.deepEqual(await verificar(ctx), []);
  });

  it('numReplicas vacío cuenta como 1 (valor por defecto de Railway)', async () => {
    const worker = instancia({ preDeployCommand: null, startCommand: 'node dist/worker.js' });
    const staging = contexto(
      responderVerificar('staging', {
        'srv-api': instancia({ numReplicas: null }),
        'srv-worker': worker,
      }),
    );
    assert.deepEqual(await verificar(staging.ctx), []);

    const produccion = contexto(
      responderVerificar('production', {
        'srv-api': instancia({ numReplicas: null, sleepApplication: false }),
        'srv-worker': { ...worker, numReplicas: null, sleepApplication: false },
      }),
    );
    const diferencias = await verificar(produccion.ctx);
    assert.deepEqual(
      diferencias.map((d) => [d.servicio, d.campo, d.esperado, d.actual]),
      [['api', 'numReplicas', 2, 1]],
    );
  });

  it('lee las réplicas y la región de multiRegionConfig, como las guarda el panel (T031)', async () => {
    const worker = instancia({
      preDeployCommand: null,
      startCommand: 'node dist/worker.js',
      sleepApplication: false,
    });
    const config = (multiRegionConfig) => ({
      services: { 'srv-api': { deploy: { numReplicas: null, multiRegionConfig } } },
    });
    const responder = (multi) => (op, v) => {
      if (op === 'Entorno') return { environment: { name: 'production', config: config(multi) } };
      if (op === 'Instancia') {
        return {
          serviceInstance:
            v.servicio === 'srv-api'
              ? instancia({ numReplicas: null, sleepApplication: false })
              : worker,
        };
      }
      throw new Error(`operación inesperada ${op}`);
    };

    const conforme = contexto(responder({ 'us-east4-eqdc4a': { numReplicas: 2 } }));
    assert.deepEqual(await verificar(conforme.ctx), []);

    const fuera = contexto(responder({ 'europe-west4-drams3a': { numReplicas: 1 } }));
    assert.deepEqual(
      (await verificar(fuera.ctx)).map((d) => [d.servicio, d.campo, d.esperado, d.actual]),
      [
        ['api', 'numReplicas', 2, 1],
        ['api', 'region', 'us-east*', 'europe-west4-drams3a'],
      ],
    );
  });

  it('falla con un entorno que no conoce', async () => {
    const { ctx } = contexto(responderVerificar('pruebas', {}));
    await assert.rejects(verificar(ctx), /entorno/i);
  });

  it('la configuración esperada sigue el contrato de variables y secretos', () => {
    assert.equal(ESPERADO.production.api.numReplicas, 2);
    assert.equal(ESPERADO.staging.api.sleepApplication, true);
    assert.equal(ESPERADO.production.worker.sleepApplication, false);
    assert.deepEqual(ESPERADO.production.api.preDeployCommand, ['node dist/scripts/migrar.js']);
  });
});

describe('errores y secretos', () => {
  it('un error GraphQL dentro de un HTTP 200 se trata como fallo', async () => {
    const { ctx } = contexto(() => {
      throw { errores: [{ message: 'Not Authorized' }] };
    });
    await assert.rejects(escalar(ctx, 'api', 2), /Not Authorized/);
  });

  it('un HTTP distinto de 2xx es un fallo', async () => {
    const { ctx } = contexto(() => ({}), {
      fetch: async () => new Response('bad gateway', { status: 502 }),
    });
    await assert.rejects(vigente(ctx, 'api'), /502/);
  });

  it('envía el token en Project-Access-Token y nunca lo imprime', async () => {
    const estado = secuencia('SUCCESS');
    const { fetchSimulado, llamadas } = apiSimulada((op) => {
      if (op === 'TokenEntorno') return { projectToken: { environmentId: ENTORNO } };
      if (op === 'CambiarImagen') return { serviceInstanceUpdate: true };
      if (op === 'Desplegar') return { serviceInstanceDeployV2: 'dep-1' };
      if (op === 'EstadoDespliegue') return { deployment: { id: 'dep-1', status: estado() } };
      throw { errores: [{ message: `token ${TOKEN} inválido` }] };
    });
    const salida = [];
    const errores = [];
    const codigo = await ejecutar(['desplegar', 'api', IMAGEN], {
      env: ENV,
      fetch: fetchSimulado,
      esperar: async () => {},
      ahora: () => 0,
      log: (l) => errores.push(l),
      imprimir: (l) => salida.push(l),
    });
    assert.equal(codigo, 0);
    assert.equal(llamadas[0].cabeceras['Project-Access-Token'], TOKEN);
    assert.ok(!JSON.stringify({ salida, errores }).includes(TOKEN));

    // Un error que repite el token tampoco lo muestra.
    const codigoError = await ejecutar(['vigente', 'api'], {
      env: ENV,
      fetch: fetchSimulado,
      esperar: async () => {},
      ahora: () => 0,
      log: (l) => errores.push(l),
      imprimir: (l) => salida.push(l),
    });
    assert.equal(codigoError, 1);
    assert.ok(!JSON.stringify({ salida, errores }).includes(TOKEN));
    assert.ok(errores.some((l) => l.includes('[oculto]')));
  });

  it('antes de escribir comprueba que el token es del entorno indicado', async () => {
    const { fetchSimulado, llamadas } = apiSimulada((op) => {
      if (op === 'TokenEntorno') return { projectToken: { environmentId: 'env-production' } };
      throw new Error(`no debía llamar a ${op}`);
    });
    const errores = [];
    const codigo = await ejecutar(['escalar', 'api', '2'], {
      env: ENV,
      fetch: fetchSimulado,
      esperar: async () => {},
      ahora: () => 0,
      log: (l) => errores.push(l),
      imprimir: () => {},
    });
    assert.equal(codigo, 1);
    assert.equal(llamadas.length, 1);
    assert.ok(errores.some((l) => /entorno/i.test(l)));
  });

  it('sin RAILWAY_TOKEN termina con un error claro', async () => {
    const errores = [];
    const codigo = await ejecutar(['vigente', 'api'], {
      env: { ...ENV, RAILWAY_TOKEN: '' },
      fetch: async () => {
        throw new Error('no debía llamar a la API');
      },
      log: (l) => errores.push(l),
      imprimir: () => {},
    });
    assert.equal(codigo, 1);
    assert.ok(errores.some((l) => l.includes('RAILWAY_TOKEN')));
  });

  it('un comando desconocido muestra el uso y sale con 1', async () => {
    const errores = [];
    const codigo = await ejecutar(['borrar-todo'], { env: ENV, log: (l) => errores.push(l) });
    assert.equal(codigo, 1);
    assert.ok(errores.join('\n').includes('Uso'));
  });
});

describe('variables y aplicar (T096)', () => {
  const responder = (nombreEntorno) => (op) => {
    if (op === 'Entorno') return { environment: { name: nombreEntorno, config: {} } };
    if (op === 'Variables') return { variableCollectionUpsert: true };
    throw new Error(`operación inesperada ${op}`);
  };

  it('escribe las variables con skipDeploys y no imprime los valores', async () => {
    const { ctx, llamadas, salida } = contexto(responder('staging'));
    await cambiarVariables(ctx, 'api', ['NODE_ENV=loadtest', 'LOGIN_LOCK_DISABLED=true', 'X=a=b']);
    const v = llamadas.find((l) => l.operacion === 'Variables').variables.input;
    assert.deepEqual(v, {
      projectId: 'proyecto-1',
      environmentId: ENTORNO,
      serviceId: 'srv-api',
      variables: { NODE_ENV: 'loadtest', LOGIN_LOCK_DISABLED: 'true', X: 'a=b' },
      skipDeploys: true,
    });
    assert.ok(!salida.join('\n').includes('loadtest'));
    assert.equal(llamadas.filter((l) => l.operacion === 'Desplegar').length, 0);
  });

  it('rechaza el perfil loadtest fuera de staging sin escribir nada', async () => {
    const { ctx, llamadas } = contexto(responder('production'));
    await assert.rejects(
      cambiarVariables(ctx, 'api', ['NODE_ENV=loadtest']),
      /solo se aplica en staging/,
    );
    await assert.rejects(
      cambiarVariables(ctx, 'api', ['LOGIN_LOCK_DISABLED=true']),
      /solo se aplica en staging/,
    );
    assert.equal(llamadas.filter((l) => l.operacion === 'Variables').length, 0);
  });

  it('restaurar el perfil normal sí se permite en cualquier entorno', async () => {
    const { ctx, llamadas } = contexto(responder('production'));
    await cambiarVariables(ctx, 'api', ['NODE_ENV=production', 'LOGIN_LOCK_DISABLED=false']);
    assert.equal(llamadas.filter((l) => l.operacion === 'Variables').length, 1);
  });

  it('rechaza pares mal escritos o una lista vacía', async () => {
    const { ctx } = contexto(responder('staging'));
    await assert.rejects(cambiarVariables(ctx, 'api', []), /al menos una/);
    await assert.rejects(cambiarVariables(ctx, 'api', ['node_env=x']), /CLAVE=valor/);
    await assert.rejects(cambiarVariables(ctx, 'api', ['=x']), /CLAVE=valor/);
  });

  it('aplicar despliega la configuración actual y espera SUCCESS', async () => {
    const estado = secuencia('DEPLOYING', 'SUCCESS');
    const { ctx, llamadas } = contexto((op) => {
      if (op === 'Desplegar') return { serviceInstanceDeployV2: 'dep-carga' };
      if (op === 'EstadoDespliegue') return { deployment: { id: 'dep-carga', status: estado() } };
      throw new Error(`operación inesperada ${op}`);
    });
    assert.equal(await aplicarConfiguracion(ctx, 'api'), 'dep-carga');
    assert.equal(llamadas.filter((l) => l.operacion === 'CambiarImagen').length, 0);
  });

  it('aplicar falla si el despliegue falla', async () => {
    const { ctx } = contexto((op) => {
      if (op === 'Desplegar') return { serviceInstanceDeployV2: 'dep-x' };
      if (op === 'EstadoDespliegue') return { deployment: { id: 'dep-x', status: 'CRASHED' } };
      throw new Error(`operación inesperada ${op}`);
    });
    await assert.rejects(aplicarConfiguracion(ctx, 'api'), /CRASHED/);
  });

  it('CLI: variables comprueba antes que el token sea del entorno', async () => {
    const { fetchSimulado, llamadas } = apiSimulada((op) => {
      if (op === 'TokenEntorno') return { projectToken: { environmentId: 'env-production' } };
      throw new Error(`operación inesperada ${op}`);
    });
    const salida = [];
    const codigo = await ejecutar(['variables', 'api', 'NODE_ENV=loadtest'], {
      env: ENV,
      fetch: fetchSimulado,
      log: (l) => salida.push(l),
    });
    assert.equal(codigo, 1);
    assert.deepEqual(
      llamadas.map((l) => l.operacion),
      ['TokenEntorno'],
    );
  });
});
