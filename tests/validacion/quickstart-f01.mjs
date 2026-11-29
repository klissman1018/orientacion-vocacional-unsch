/**
 * Validación automatizada de la tabla manual del quickstart (§3, filas 1 a 15) de F01 (T167).
 * Recorre cada fila en un celular emulado (Pixel 7) y comprueba la BD cuando la fila lo pide.
 *
 * Usa un entorno AISLADO, nunca la base de desarrollo (ver checklists/validacion-f01.md):
 *   - PostgreSQL de pruebas (:5433), base `orientacion_validacion`, migrada y sembrada;
 *   - API compilada en :3500 con JWT_ACCESS_TTL=60 y TRUST_PROXY_HOPS=1, Redis :6380/4;
 *   - `vite preview` en :4175 con API_PROXY_TARGET=http://localhost:3500.
 *
 *   node tests/validacion/quickstart-f01.mjs
 *
 * Variables: BASE (http://localhost:4175), API (http://localhost:3500), BD_URL (la de arriba),
 * CONTENEDOR_PG (orientacion-test-postgres-test-1), REDIS_URL (redis://localhost:6380/4).
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium, devices } from '@playwright/test';

const BASE = process.env.BASE ?? 'http://localhost:4175';
const API = process.env.API ?? 'http://localhost:3500';
const BD_URL =
  process.env.BD_URL ??
  'postgresql://orientacion:orientacion@localhost:5433/orientacion_validacion?schema=public';
const REDIS_URL = process.env.REDIS_URL ?? 'redis://localhost:6380/4';
const CONTENEDOR_PG = process.env.CONTENEDOR_PG ?? 'orientacion-test-postgres-test-1';
const BACKEND = fileURLToPath(new URL('../../backend/', import.meta.url));
const PASSWORD = 'clave1234';
const ANIO = Number(
  new Intl.DateTimeFormat('es-PE', { year: 'numeric', timeZone: 'America/Lima' }).format(
    new Date(),
  ),
);

if (!new URL(BD_URL).pathname.endsWith('_validacion')) {
  throw new Error('La validación solo corre sobre una base cuyo nombre termina en _validacion.');
}

/** Credenciales del administrador inicial, del .env de la raíz (las mismas que usó el seed). */
function adminInicial() {
  const env = readFileSync(new URL('../../.env', import.meta.url), 'utf8');
  const valor = (clave) => env.match(new RegExp(`^${clave}=(.*)$`, 'm'))?.[1]?.trim();
  return {
    email: valor('ADMIN_INICIAL_EMAIL').toLowerCase(),
    password: valor('ADMIN_INICIAL_PASSWORD'),
  };
}

function sql(consulta) {
  const nombre = new URL(BD_URL).pathname.slice(1);
  const r = spawnSync(
    'docker',
    ['exec', CONTENEDOR_PG, 'psql', '-U', 'orientacion', '-d', nombre, '-tAc', consulta],
    { encoding: 'utf8' },
  );
  if (r.status !== 0) throw new Error(r.stderr);
  return r.stdout.trim();
}

function backend(argumentos) {
  const r = spawnSync('npx', argumentos, {
    cwd: BACKEND,
    env: { ...process.env, DATABASE_URL: BD_URL, REDIS_URL },
    encoding: 'utf8',
    shell: process.platform === 'win32',
  });
  if (r.status !== 0) throw new Error(`${argumentos.join(' ')}: ${r.stdout}\n${r.stderr}`);
  return r.stdout;
}

async function api(ruta, { metodo = 'GET', cuerpo, token, cabeceras = {} } = {}) {
  const r = await fetch(`${API}/api/v1${ruta}`, {
    method: metodo,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...cabeceras,
    },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const texto = await r.text();
  return { status: r.status, cuerpo: texto ? JSON.parse(texto) : null };
}

const correo = (p) => `${p}-${Date.now()}-${Math.floor(Math.random() * 1e4)}@prueba.local`;

const resultados = [];
async function fila(n, titulo, fn) {
  const inicio = Date.now();
  try {
    const detalle = await fn();
    resultados.push({ n, titulo, ok: true, detalle: detalle ?? '' });
  } catch (error) {
    resultados.push({
      n,
      titulo,
      ok: false,
      detalle: String(error?.message ?? error).split('\n')[0],
    });
  }
  const r = resultados.at(-1);
  console.log(`${r.ok ? '✓' : '✗'} ${n}. ${titulo} (${Date.now() - inicio} ms) ${r.detalle}`);
}

function esperar(condicion, mensaje) {
  if (!condicion) throw new Error(mensaje);
}

const navegador = await chromium.launch();
const nuevoContexto = () =>
  navegador.newContext({ ...devices['Pixel 7'], locale: 'es-PE', baseURL: BASE });

async function ingresar(page, email, password = PASSWORD) {
  await page.goto('/ingresar');
  await page.getByLabel('Correo').fill(email);
  await page.getByLabel('Contraseña', { exact: true }).fill(password);
  await page.getByRole('button', { name: /^ingresar$/i }).click();
}

async function hastaPasoDatos(page, email) {
  await page.goto('/');
  await page.getByRole('link', { name: /crear mi cuenta/i }).click();
  await page.getByRole('radio', { name: /estoy por postular/i }).check();
  await page.getByRole('button', { name: /continuar/i }).click();
  await page.getByLabel('Correo').fill(email);
  await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: /continuar/i }).click();
  await page.waitForURL(/\/registro\/datos$/);
}

// Estado compartido entre filas.
const menor = { email: correo('val-menor') };
const postulante = { email: correo('val-postulante') };
let admin;

try {
  await fila(1, 'Registro de un postulante de 16 años con tutor', async () => {
    const page = await (await nuevoContexto()).newPage();
    const t0 = Date.now();
    await hastaPasoDatos(page, menor.email);
    await page.getByLabel('¿En qué año naciste?').fill(String(ANIO - 16));
    await page.getByRole('checkbox', { name: /mamá, papá o tutor/i }).check();
    await page.getByLabel(/correo de tu mamá, papá o tutor/i).fill('tutor.val@prueba.local');
    await page.getByRole('checkbox', { name: /términos de uso/i }).check();
    await page.getByRole('checkbox', { name: /política de privacidad/i }).check();
    await page.getByRole('button', { name: /crear mi cuenta/i }).click();
    await page.waitForURL(/\/inicio$/);
    await page.getByRole('heading', { level: 1, name: /¡hola/i }).waitFor();
    const segundos = ((Date.now() - t0) / 1000).toFixed(1);
    const tipos = sql(
      `select string_agg(tipo::text, ',' order by tipo) from consentimientos c join usuarios u on u.id = c.usuario_id where u.email = '${menor.email}'`,
    );
    esperar(tipos === 'terminos,privacidad,tutor', `consentimientos: ${tipos}`);
    esperar(Number(segundos) < 120, `tardó ${segundos} s`);
    await page.context().close();
    return `/inicio en ${segundos} s; consentimientos: ${tipos}`;
  });

  await fila(2, 'Registro con 13 años', async () => {
    const antes = Number(sql('select count(*) from usuarios'));
    const page = await (await nuevoContexto()).newPage();
    await hastaPasoDatos(page, correo('val-13'));
    await page.getByLabel('¿En qué año naciste?').fill(String(ANIO - 13));
    await page.getByRole('button', { name: /crear mi cuenta/i }).click();
    await page.waitForURL(/\/registro\/menor$/);
    const despues = Number(sql('select count(*) from usuarios'));
    esperar(antes === despues, `usuarios: ${antes} → ${despues}`);
    await page.context().close();
    return `/registro/menor; usuarios ${antes} → ${despues}`;
  });

  await fila(3, 'Registro con un correo ya registrado', async () => {
    const page = await (await nuevoContexto()).newPage();
    await hastaPasoDatos(page, menor.email);
    await page.getByLabel('¿En qué año naciste?').fill(String(ANIO - 20));
    await page.getByRole('checkbox', { name: /términos de uso/i }).check();
    await page.getByRole('checkbox', { name: /política de privacidad/i }).check();
    await page.getByRole('button', { name: /crear mi cuenta/i }).click();
    await page.getByText('Ya existe una cuenta con este correo').first().waitFor();
    await page.context().close();
    return 'mensaje "Ya existe una cuenta con este correo. ¿Quieres ingresar?"';
  });

  await fila(4, 'Bloqueo tras 5 fallos y acceso desde otro origen', async () => {
    // Cuenta propia: el bloqueo (correo + IP) dura 15 minutos y no debe afectar a otras filas.
    const email = correo('val-bloqueo');
    const alta = await api('/auth/registro', {
      metodo: 'POST',
      cuerpo: {
        rol: 'postulante',
        email,
        password: PASSWORD,
        anioNacimiento: ANIO - 18,
        consentimientos: { terminosVersion: 1, privacidadVersion: 1 },
      },
    });
    esperar(alta.status === 201, `registro ${alta.status}`);
    const page = await (await nuevoContexto()).newPage();
    for (let i = 1; i <= 5; i += 1) {
      await ingresar(page, email, 'incorrecta9');
      await page
        .getByRole('alert')
        .filter({ hasText: 'El correo o la contraseña no coinciden' })
        .waitFor();
    }
    await ingresar(page, email, PASSWORD);
    await page
      .getByText(/Hiciste varios intentos seguidos/)
      .first()
      .waitFor();
    const reloj = await page
      .locator('[aria-hidden="true"]')
      .filter({ hasText: /^\d+:\d\d$/ })
      .first()
      .textContent();
    esperar(/^1[45]:\d\d$/.test(reloj ?? ''), `cuenta regresiva: ${reloj}`);
    const otro = await api('/auth/login', {
      metodo: 'POST',
      cuerpo: { email, password: PASSWORD },
      cabeceras: { 'X-Forwarded-For': '10.77.0.1' },
    });
    esperar(otro.status === 200, `desde otra IP: ${otro.status}`);
    await page.context().close();
    return `5 mensajes genéricos; 6.º: bloqueo con cuenta regresiva ${reloj}; otra IP → 200`;
  });

  await fila(5, 'Renovación silenciosa al vencer el access token (TTL 60 s)', async () => {
    const r = await api('/auth/registro', {
      metodo: 'POST',
      cuerpo: {
        rol: 'postulante',
        email: postulante.email,
        password: PASSWORD,
        anioNacimiento: ANIO - 18,
        consentimientos: { terminosVersion: 1, privacidadVersion: 1 },
      },
    });
    esperar(r.status === 201, `registro ${r.status}`);
    const page = await (await nuevoContexto()).newPage();
    await ingresar(page, postulante.email);
    await page.waitForURL(/\/inicio$/);
    await page.waitForTimeout(65_000);
    const refresh = page.waitForResponse((res) => res.url().endsWith('/api/v1/auth/refresh'));
    await page.getByRole('link', { name: 'Perfil', exact: true }).click();
    const respuesta = await refresh;
    await page.getByRole('heading', { level: 1, name: 'Mi perfil' }).waitFor();
    esperar(respuesta.status() === 200, `refresh ${respuesta.status()}`);
    esperar(!page.url().includes('/ingresar'), 'pidió la contraseña');
    await page.context().close();
    return 'tras 65 s, /auth/refresh 200 y /perfil sin pedir la contraseña';
  });

  await fila(6, 'Token copiado y usado después del cierre de sesión', async () => {
    const login = await api('/auth/login', {
      metodo: 'POST',
      cuerpo: { email: postulante.email, password: PASSWORD },
    });
    const token = login.cuerpo.accessToken;
    const salida = await api('/auth/logout', {
      metodo: 'POST',
      token,
      cabeceras: { Origin: BASE },
    });
    const perfil = await api('/perfil', { token });
    esperar(
      salida.status === 204 && perfil.status === 401,
      `logout ${salida.status}, perfil ${perfil.status}`,
    );
    return `logout 204; GET /perfil con el token anterior → ${perfil.status} ${perfil.cuerpo.code}`;
  });

  await fila(7, 'Postulante en la administración', async () => {
    const page = await (await nuevoContexto()).newPage();
    await ingresar(page, postulante.email);
    await page.waitForURL(/\/inicio$/);
    await page.goto('/admin/usuarios');
    await page.waitForURL(/\/sin-permiso$/);
    const login = await api('/auth/login', {
      metodo: 'POST',
      cuerpo: { email: postulante.email, password: PASSWORD },
    });
    const r = await api('/admin/usuarios', { token: login.cuerpo.accessToken });
    esperar(r.status === 403, `API ${r.status}`);
    await page.context().close();
    return `/sin-permiso y GET /admin/usuarios → 403 ${r.cuerpo.code}`;
  });

  await fila(8, 'Guardado parcial del perfil', async () => {
    const page = await (await nuevoContexto()).newPage();
    await ingresar(page, postulante.email);
    await page.waitForURL(/\/inicio$/);
    await page.getByRole('link', { name: 'Perfil', exact: true }).click();
    const sobreTi = page.getByRole('region', { name: 'Sobre ti' });
    await sobreTi.getByLabel('Nombres').fill('Valeria');
    await sobreTi.getByRole('button', { name: 'Guardar' }).click();
    await sobreTi.getByText('Guardado').waitFor();
    await page.getByRole('link', { name: 'Inicio', exact: true }).click();
    await page.getByRole('link', { name: 'Perfil', exact: true }).click();
    const valor = await page
      .getByRole('region', { name: 'Sobre ti' })
      .getByLabel('Nombres')
      .inputValue();
    const avance = await page
      .getByRole('progressbar', { name: /avance de tu perfil/i })
      .getAttribute('aria-valuenow');
    esperar(valor === 'Valeria' && Number(avance) < 100, `nombre ${valor}, avance ${avance}`);
    postulante.page = page;
    return `nombre conservado; avance ${avance} % (muestra lo que falta)`;
  });

  await fila(9, 'Postulante → estudiante sin aprobación', async () => {
    const page = postulante.page;
    await page.getByRole('button', { name: /ya ingresé, ahora soy estudiante/i }).click();
    const dialogo = page.getByRole('dialog', { name: /ahora soy estudiante/i });
    await dialogo.getByLabel('Carrera').selectOption({ index: 1 });
    await dialogo.getByLabel('Ciclo').fill('1');
    await dialogo.getByRole('button', { name: /confirmar/i }).click();
    await dialogo.getByText(/ya eres estudiante/i).waitFor();
    const rol = sql(`select rol from usuarios where email = '${postulante.email}'`);
    const auditoria = sql(
      `select count(*) from auditoria a join usuarios u on u.id = a.usuario_id where u.email = '${postulante.email}' and a.accion = 'cambio_rol'`,
    );
    esperar(rol === 'estudiante' && auditoria === '1', `rol ${rol}, auditoría ${auditoria}`);
    await page.context().close();
    return `rol = estudiante; auditoría cambio_rol = ${auditoria}`;
  });

  await fila(10, 'Primer ingreso del administrador inicial', async () => {
    admin = adminInicial();
    const page = await (await nuevoContexto()).newPage();
    await ingresar(page, admin.email, admin.password);
    await page.waitForURL(/\/cambiar-contrasena$/);
    await page.getByLabel('Contraseña que te dieron').fill(admin.password);
    admin.password = 'AdminValidacion2026';
    await page.getByLabel('Contraseña nueva').fill(admin.password);
    await page.getByRole('button', { name: /^guardar$/i }).click();
    await page.waitForURL(/\/aceptar-documentos/);
    await page.getByRole('checkbox', { name: /términos de uso/i }).check();
    await page.getByRole('checkbox', { name: /política de privacidad/i }).check();
    await page.getByRole('button', { name: /aceptar y continuar/i }).click();
    await page.waitForURL(/\/admin\/usuarios$/);
    admin.page = page;
    return 'pide cambiar la contraseña antes de continuar (y luego aceptar los documentos)';
  });

  await fila(11, 'Crear, buscar, suspender y reactivar un orientador', async () => {
    const page = admin.page;
    const email = correo('val-orientador');
    await page.getByRole('link', { name: /crear cuenta/i }).click();
    await page.getByRole('radio', { name: /orientador/i }).check();
    await page.getByLabel('Correo').fill(email);
    await page.getByLabel('Nombres').fill('Orlando');
    await page.getByLabel('Apellidos').fill('Validación');
    await page.getByLabel('Contraseña temporal', { exact: true }).fill('Temporal2026');
    await page.getByRole('button', { name: /crear cuenta/i }).click();
    await page.waitForURL(/\/admin\/usuarios(\?.*)?$/);
    await page.getByLabel('Buscar por correo o nombre').fill(email);
    const fila_ = page.getByRole('row').filter({ hasText: email });
    await fila_.getByRole('button', { name: /suspender/i }).click();
    await page
      .getByRole('dialog', { name: /suspender/i })
      .getByRole('button', { name: /sí, suspender/i })
      .click();
    await fila_.getByText('Suspendida').waitFor();

    const otra = await (await nuevoContexto()).newPage();
    await ingresar(otra, email, 'Temporal2026');
    await otra.getByText(/Tu cuenta está suspendida/).waitFor();

    await fila_.getByRole('button', { name: /reactivar/i }).click();
    await page
      .getByRole('dialog', { name: /reactivar/i })
      .getByRole('button', { name: /sí, reactivar/i })
      .click();
    await fila_.getByText('Activa').waitFor();
    await ingresar(otra, email, 'Temporal2026');
    await otra.waitForURL(/\/cambiar-contrasena$/);
    await otra.context().close();
    return 'aviso de cuenta suspendida; tras reactivarla entra (y debe cambiar la contraseña temporal)';
  });

  await fila(12, 'Suspender al único administrador', async () => {
    const page = admin.page;
    await page.getByLabel('Buscar por correo o nombre').fill(admin.email);
    const propia = page.getByRole('row').filter({ hasText: admin.email });
    await propia.waitFor();
    const boton = propia.getByRole('button', { name: /suspender/i });
    if ((await boton.count()) === 0) {
      return 'la fila propia no ofrece "Suspender" (ver desviación D-02)';
    }
    await boton.click();
    await page
      .getByRole('dialog', { name: /suspender/i })
      .getByRole('button', { name: /sí, suspender/i })
      .click();
    const mensaje = await page.getByRole('dialog').getByRole('alert').textContent();
    // API: el único administrador activo tampoco puede eliminar su cuenta (US6).
    const login = await api('/auth/login', {
      metodo: 'POST',
      cuerpo: { email: admin.email, password: admin.password },
    });
    const eliminar = await api('/cuenta/eliminacion', {
      metodo: 'POST',
      token: login.cuerpo.accessToken,
      cuerpo: { password: admin.password },
    });
    esperar(
      eliminar.status === 409 && eliminar.cuerpo.code === 'ultimo_administrador',
      `eliminar ${eliminar.status}`,
    );
    if (!/al menos un administrador activo/.test(mensaje ?? '')) {
      throw new Error(
        `mensaje al suspenderse: "${mensaje}" (eliminar su cuenta sí da ultimo_administrador)`,
      );
    }
    return `mensaje: "${mensaje}"`;
  });

  await fila(13, 'Eliminar la cuenta y cancelar dentro del plazo', async () => {
    const page = await (await nuevoContexto()).newPage();
    await ingresar(page, menor.email);
    await page.waitForURL(/\/inicio$/);
    const perfilAntes = sql(
      `select row_to_json(p)::text from perfiles p join usuarios u on u.id = p.usuario_id where u.email = '${menor.email}'`,
    );
    await page.goto('/cuenta/eliminar');
    await page.getByLabel('Tu contraseña').fill(PASSWORD);
    await page.getByRole('button', { name: /^eliminar mi cuenta$/i }).click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /sí, eliminar mi cuenta/i })
      .click();
    await page.getByRole('heading', { level: 1, name: /Tu cuenta se eliminará el/ }).waitFor();
    esperar(
      sql(`select estado from usuarios where email = '${menor.email}'`) === 'pendiente_eliminacion',
      'no quedó pendiente',
    );
    await ingresar(page, menor.email);
    await page.waitForURL(/\/cancelar-eliminacion$/);
    await page.getByRole('button', { name: /cancelar la eliminación/i }).click();
    await page.waitForURL(/\/(inicio|orientador|admin\/usuarios)$/);
    const estado = sql(`select estado from usuarios where email = '${menor.email}'`);
    const perfilDespues = sql(
      `select row_to_json(p)::text from perfiles p join usuarios u on u.id = p.usuario_id where u.email = '${menor.email}'`,
    );
    esperar(
      estado === 'activa' && perfilAntes === perfilDespues,
      `estado ${estado}; perfil igual: ${perfilAntes === perfilDespues}`,
    );
    await page.context().close();
    return 'estado activa y perfil idéntico al de antes de la solicitud';
  });

  await fila(
    14,
    'Eliminar otra vez y forzar el vencimiento (worker:anonimizar-ahora --vencer)',
    async () => {
      const login = await api('/auth/login', {
        metodo: 'POST',
        cuerpo: { email: menor.email, password: PASSWORD },
      });
      const pedido = await api('/cuenta/eliminacion', {
        metodo: 'POST',
        token: login.cuerpo.accessToken,
        cuerpo: { password: PASSWORD },
      });
      esperar(pedido.status === 202, `solicitud ${pedido.status}`);
      const id = sql(`select id from usuarios where email = '${menor.email}'`);
      const salida = backend(['tsx', 'scripts/anonimizar-ahora.ts', '--vencer'])
        .trim()
        .split('\n')
        .at(-1);
      const usuario = sql(
        `select coalesce(email,'NULL') || '|' || estado from usuarios where id = '${id}'`,
      );
      const perfil = sql(
        `select concat_ws('|', nombres, apellidos, anio_nacimiento, colegio_procedencia, carrera_id, ciclo) || '|' || preferencias::text from perfiles where usuario_id = '${id}'`,
      );
      const consentimientos = sql(
        `select count(*) || ' filas, con ip: ' || count(ip) || ', con email_tutor: ' || count(email_tutor) from consentimientos where usuario_id = '${id}'`,
      );
      const otra = await api('/auth/registro', {
        metodo: 'POST',
        cuerpo: {
          rol: 'postulante',
          email: menor.email,
          password: PASSWORD,
          anioNacimiento: ANIO - 20,
          consentimientos: { terminosVersion: 1, privacidadVersion: 1 },
        },
      });
      esperar(usuario === 'NULL|anonimizada', `usuario: ${usuario}`);
      esperar(perfil === '|{}', `perfil: ${perfil}`);
      esperar(
        /con ip: 0, con email_tutor: 0$/.test(consentimientos) && !consentimientos.startsWith('0 '),
        consentimientos,
      );
      esperar(
        otra.status === 201 && otra.cuerpo.usuario.id !== id,
        `nuevo registro ${otra.status}`,
      );
      return `${salida} usuarios.email NULL; perfil vacío; consentimientos: ${consentimientos}; mismo correo → 201 con id nuevo`;
    },
  );

  await fila(15, 'Publicar la versión 2 de los términos e ingresar', async () => {
    const salida = backend([
      'tsx',
      'scripts/publicar-documento-legal.ts',
      '--tipo=terminos',
      '--archivo=prisma/legal/terminos-v2.md',
    ]);
    const page = await (await nuevoContexto()).newPage();
    await ingresar(page, admin.email, admin.password);
    await page.waitForURL(/\/aceptar-documentos/);
    await page.getByRole('heading', { level: 1, name: /Actualizamos nuestras reglas/ }).waitFor();
    await page.getByRole('checkbox', { name: /nueva versión de los términos de uso/i }).check();
    await page.getByRole('button', { name: /aceptar y continuar/i }).click();
    await page.waitForURL(/\/admin\/usuarios$/);
    await page.context().close();
    return `${salida.trim().split('\n').at(-1)} → se pide aceptar la nueva versión ("Actualizamos nuestras reglas…")`;
  });
} finally {
  await navegador.close();
}

console.log('\n| # | Fila | Resultado | Evidencia |\n|---|---|---|---|');
for (const r of resultados) {
  console.log(
    `| ${r.n} | ${r.titulo} | ${r.ok ? '✅' : '❌'} | ${r.detalle.replaceAll('|', '\\|')} |`,
  );
}
process.exitCode = resultados.every((r) => r.ok) ? 0 : 1;
