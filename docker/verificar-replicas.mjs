/**
 * Verificación de T158: con 2 réplicas detrás de nginx, la sesión, el bloqueo por intentos y el
 * rate limiting se comparten (Redis) aunque cada petición caiga en una réplica distinta.
 *
 *   node docker/verificar-replicas.mjs [http://localhost:8080]
 *
 * Usa la cabecera `X-Replica` que añade docker/nginx-replicas.conf. Crea una cuenta de prueba
 * (`*@prueba.local`): apunta las réplicas a una base que no sea la de desarrollo (quickstart §4).
 */
const BASE = process.argv[2] ?? 'http://localhost:8080';
const ORIGEN = process.env.ORIGEN ?? 'http://localhost:5173';
const PASSWORD = 'clave1234';
const MAX_INTENTOS = 40;

let fallos = 0;
function comprobar(condicion, mensaje) {
  console.log(`${condicion ? '✓' : '✗'} ${mensaje}`);
  if (!condicion) fallos += 1;
}

async function pedir(ruta, { metodo = 'GET', cuerpo, cabeceras = {} } = {}) {
  const respuesta = await fetch(`${BASE}${ruta}`, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', ...cabeceras },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const texto = await respuesta.text();
  return {
    status: respuesta.status,
    replica: respuesta.headers.get('x-replica'),
    cookie: respuesta.headers.get('set-cookie')?.split(';')[0] ?? null,
    cuerpo: texto ? JSON.parse(texto) : null,
  };
}

const anio = new Date().getFullYear() - 20;

async function registrar() {
  const vigentes = await pedir('/api/v1/documentos-legales/vigentes');
  const email = `replicas-${Date.now()}-${Math.floor(Math.random() * 1e6)}@prueba.local`;
  const res = await pedir('/api/v1/auth/registro', {
    metodo: 'POST',
    cuerpo: {
      rol: 'postulante',
      email,
      password: PASSWORD,
      anioNacimiento: anio,
      consentimientos: {
        terminosVersion: vigentes.cuerpo.terminos.version,
        privacidadVersion: vigentes.cuerpo.privacidad.version,
      },
    },
  });
  if (res.status !== 201) throw new Error(`Registro: ${res.status} ${JSON.stringify(res.cuerpo)}`);
  return email;
}

async function main() {
  const replicas = new Set();
  for (let i = 0; i < 10; i += 1) replicas.add((await pedir('/health')).replica);
  comprobar(replicas.size === 2, `nginx reparte entre 2 réplicas: ${[...replicas].join(', ')}`);

  // 1. Sesión: login en la réplica A, refresh en la B.
  const email = await registrar();
  const login = await pedir('/api/v1/auth/login', {
    metodo: 'POST',
    cuerpo: { email, password: PASSWORD },
  });
  comprobar(login.status === 200 && login.cookie, `login 200 en la réplica ${login.replica}`);
  let cookie = login.cookie;
  let refreshEnB = null;
  for (let i = 0; i < MAX_INTENTOS && !refreshEnB; i += 1) {
    const refresh = await pedir('/api/v1/auth/refresh', {
      metodo: 'POST',
      cabeceras: { Cookie: cookie, Origin: ORIGEN },
    });
    if (refresh.status !== 200) {
      comprobar(false, `refresh ${refresh.status} en ${refresh.replica}`);
      break;
    }
    cookie = refresh.cookie;
    if (refresh.replica !== login.replica) refreshEnB = refresh;
  }
  comprobar(
    refreshEnB?.status === 200,
    `refresh 200 en la otra réplica (${refreshEnB?.replica}) con la cookie emitida por ${login.replica}`,
  );
  const sesion = await pedir('/api/v1/auth/sesion', {
    cabeceras: { Authorization: `Bearer ${refreshEnB?.cuerpo?.accessToken}` },
  });
  comprobar(sesion.status === 200, `GET /auth/sesion 200 con el token nuevo (${sesion.replica})`);

  // 2. Bloqueo: 5 fallos repartidos entre ambas réplicas producen el bloqueo del par.
  const otro = await registrar();
  const enFallos = new Set();
  for (let i = 0; i < 5; i += 1) {
    const fallo = await pedir('/api/v1/auth/login', {
      metodo: 'POST',
      cuerpo: { email: otro, password: 'incorrecta9' },
    });
    enFallos.add(fallo.replica);
    if (fallo.status !== 401)
      comprobar(false, `fallo ${i + 1}: se esperaba 401 y fue ${fallo.status}`);
  }
  comprobar(
    enFallos.size === 2,
    `los 5 fallos cayeron en ambas réplicas (${[...enFallos].join(', ')})`,
  );
  const bloqueado = await pedir('/api/v1/auth/login', {
    metodo: 'POST',
    cuerpo: { email: otro, password: PASSWORD },
  });
  comprobar(
    bloqueado.status === 429 && bloqueado.cuerpo?.code === 'cuenta_bloqueada_temporalmente',
    `6.º intento, con la contraseña correcta: ${bloqueado.status} ${bloqueado.cuerpo?.code} (${bloqueado.replica})`,
  );

  // 3. Rate limiting: el límite de registros por IP (10/min) se cuenta entre las dos réplicas.
  const enLimite = new Set();
  let primer429 = null;
  for (let i = 1; i <= 15 && !primer429; i += 1) {
    const res = await pedir('/api/v1/auth/registro', { metodo: 'POST', cuerpo: {} });
    enLimite.add(res.replica);
    if (res.status === 429) primer429 = i;
  }
  // Ya se hicieron 2 registros válidos en este minuto: el límite llega antes de la petición 10.
  comprobar(
    primer429 !== null && primer429 <= 9 && enLimite.size === 2,
    `rate limiting compartido: 429 en la petición ${primer429} de registro, repartidas en ${enLimite.size} réplicas`,
  );

  console.log(fallos === 0 ? '\nTodo correcto.' : `\n${fallos} comprobaciones fallaron.`);
  process.exitCode = fallos === 0 ? 0 : 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
