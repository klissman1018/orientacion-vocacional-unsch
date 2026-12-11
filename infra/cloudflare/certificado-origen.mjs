#!/usr/bin/env node
// Vigila el certificado de origen de la API (research R-11): se conecta directamente al destino
// de Railway (el CNAME de borde.json) con SNI = host propio, como hace Cloudflare en modo
// Full (strict), y comprueba que el certificado sea válido para ese nombre y le queden al menos
// 21 días. Si Railway sirve su `*.up.railway.app` o el certificado caduca, Cloudflare respondería
// 526: este script lo detecta antes. Node 22, sin dependencias.
//
//   node infra/cloudflare/certificado-origen.mjs                    → los hosts de la API de borde.json
//   node infra/cloudflare/certificado-origen.mjs api.impulsov.com   → solo ese host
//
// Sale con 1 si algún host falla. Solo lee: no necesita tokens.

import { readFileSync } from 'node:fs';
import { checkServerIdentity, connect } from 'node:tls';
import { pathToFileURL } from 'node:url';

const DIA = 86_400_000;
export const DIAS_MINIMOS = 21; // Railway renueva cuando faltan 30
const ESPERA_MS = 15_000;
const RUNBOOK = 'docs/operacion/runbook.md, "Certificado de origen (526)"';

const fecha = (ms) => new Date(ms).toISOString().slice(0, 10);

/** Nombres que cubre el certificado (SAN, o el CN si no hay SAN). */
function nombresDe(certificado) {
  const san = (certificado.subjectaltname ?? '')
    .split(',')
    .map((n) => n.trim())
    .filter((n) => n.startsWith('DNS:'))
    .map((n) => n.slice(4));
  return san.length > 0 ? san : [certificado.subject?.CN].filter(Boolean);
}

/**
 * Evalúa el certificado que sirvió el origen. Devuelve `null` si sirve para `nombre` y le quedan
 * al menos `diasMinimos` días, o el motivo del fallo.
 */
export function evaluar(certificado, { nombre, ahora = Date.now(), diasMinimos = DIAS_MINIMOS }) {
  if (!certificado.autorizado) {
    return `la cadena del certificado no es válida (${certificado.errorAutorizacion ?? 'sin detalle'}); Cloudflare respondería 526. Ver ${RUNBOOK}`;
  }
  if (checkServerIdentity(nombre, certificado) !== undefined) {
    return `el certificado no es válido para ${nombre} (cubre ${nombresDe(certificado).join(', ') || 'ningún nombre'}): Railway puede estar reemitiendo, y Cloudflare respondería 526 en Full (strict). Ver ${RUNBOOK}`;
  }
  const vence = Date.parse(certificado.valid_to);
  if (Number.isNaN(vence)) return `fecha de vencimiento ilegible: "${certificado.valid_to}"`;
  if (vence <= ahora) return `el certificado venció el ${fecha(vence)}. Ver ${RUNBOOK}`;
  const dias = Math.floor((vence - ahora) / DIA);
  if (dias < diasMinimos) {
    return `le quedan ${dias} días (mínimo ${diasMinimos}); vence el ${fecha(vence)}. Railway renueva a los 30 días: revisa el dominio en Railway. Ver ${RUNBOOK}`;
  }
  return null;
}

/** Conexión TLS real: devuelve el certificado del origen y si la cadena es de confianza. */
export function conectarTls({ host, servername, port }) {
  return new Promise((resolver, rechazar) => {
    // rejectUnauthorized: false para poder informar del motivo; la validez se decide en `evaluar`.
    const socket = connect({ host, servername, port, rejectUnauthorized: false }, () => {
      const certificado = socket.getPeerCertificate();
      resolver({
        autorizado: socket.authorized,
        errorAutorizacion: socket.authorizationError
          ? String(socket.authorizationError)
          : undefined,
        subject: certificado.subject,
        subjectaltname: certificado.subjectaltname,
        valid_from: certificado.valid_from,
        valid_to: certificado.valid_to,
      });
      socket.end();
    });
    socket.setTimeout(ESPERA_MS, () =>
      socket.destroy(Object.assign(new Error('sin respuesta'), { code: 'ETIMEDOUT' })),
    );
    socket.on('error', rechazar);
  });
}

/** Comprueba un host contra su destino de Railway. Nunca lanza: los errores son un `motivo`. */
export async function comprobar({
  nombre,
  destino,
  conectar = conectarTls,
  ahora = Date.now(),
  diasMinimos = DIAS_MINIMOS,
}) {
  let certificado;
  try {
    certificado = await conectar({ host: destino, servername: nombre, port: 443 });
  } catch (error) {
    const codigo = error?.code ?? (error instanceof Error ? error.message : String(error));
    return { nombre, destino, dias: null, motivo: `no se pudo conectar a ${destino} (${codigo})` };
  }
  const motivo = evaluar(certificado, { nombre, ahora, diasMinimos });
  const vence = Date.parse(certificado.valid_to);
  const dias = Number.isNaN(vence) ? null : Math.floor((vence - ahora) / DIA);
  return { nombre, destino, dias, motivo };
}

/** Hosts de la API y su destino de Railway: los CNAME de borde.json hacia `*.up.railway.app`. */
export function destinosDe(borde) {
  return (borde.dns ?? [])
    .filter((r) => r.tipo === 'CNAME' && String(r.contenido).endsWith('.up.railway.app'))
    .map((r) => ({ nombre: r.nombre, destino: r.contenido }));
}

const leerBorde = () => JSON.parse(readFileSync(new URL('./borde.json', import.meta.url), 'utf8'));

/** CLI. Devuelve el código de salida. */
export async function ejecutar(
  argumentos,
  { borde = leerBorde(), conectar = conectarTls, ahora = Date.now(), log = console.log } = {},
) {
  const pedidos = argumentos.filter((a) => !a.startsWith('--'));
  const todos = destinosDe(borde);
  const destinos = pedidos.length ? todos.filter((d) => pedidos.includes(d.nombre)) : todos;
  const desconocidos = pedidos.filter((p) => !todos.some((d) => d.nombre === p));
  if (desconocidos.length > 0 || destinos.length === 0) {
    log(
      `✗ borde.json no tiene un CNAME de Railway para: ${desconocidos.join(', ') || 'ningún host'}`,
    );
    return 1;
  }

  let fallos = 0;
  for (const { nombre, destino } of destinos) {
    const r = await comprobar({ nombre, destino, conectar, ahora });
    if (r.motivo) fallos += 1;
    log(
      r.motivo
        ? `✗ ${nombre} (origen ${destino}) — ${r.motivo}`
        : `✓ ${nombre} (origen ${destino}): válido, quedan ${r.dias} días`,
    );
  }
  return fallos === 0 ? 0 : 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = await ejecutar(process.argv.slice(2));
}
