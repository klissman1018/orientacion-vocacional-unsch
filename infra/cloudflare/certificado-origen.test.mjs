// Pruebas de certificado-origen.mjs (T061) con certificados simulados (node --test, sin red).
// El script se conecta al destino de Railway con SNI = host propio y comprueba que el certificado
// sirve para ese nombre y le quedan al menos 21 días (research R-11). Lo implementa T067.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { comprobar, destinosDe, ejecutar, evaluar } from './certificado-origen.mjs';

const AHORA = Date.parse('2026-12-11T12:00:00Z');
const DIA = 86_400_000;
const NOMBRE = 'api.impulsov.com';
const DESTINO = '0r7j9meb.up.railway.app';

/** Fecha con el formato de OpenSSL que da `getPeerCertificate()`: `Mar  1 12:00:00 2027 GMT`. */
function formatoOpenssl(ms) {
  const d = new Date(ms);
  const mes = d.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' });
  const dia = String(d.getUTCDate()).padStart(2, ' ');
  const hora = d.toISOString().slice(11, 19);
  return `${mes} ${dia} ${hora} ${d.getUTCFullYear()} GMT`;
}

/** Certificado como lo devuelve la conexión TLS: válido para `nombres`, vence en `dias`. */
function certificado({ nombres = [NOMBRE], dias = 60, autorizado = true, error } = {}) {
  return {
    autorizado,
    errorAutorizacion: error,
    subject: { CN: nombres[0] },
    subjectaltname: nombres.map((n) => `DNS:${n}`).join(', '),
    valid_from: formatoOpenssl(AHORA - 30 * DIA),
    valid_to: formatoOpenssl(AHORA + dias * DIA),
  };
}

describe('evaluar', () => {
  it('válido para el nombre y con 60 días → éxito', () => {
    assert.equal(evaluar(certificado(), { nombre: NOMBRE, ahora: AHORA }), null);
  });

  it('justo 21 días todavía es éxito', () => {
    assert.equal(evaluar(certificado({ dias: 21 }), { nombre: NOMBRE, ahora: AHORA }), null);
  });

  it('un comodín del dominio cubre el host', () => {
    const comodin = certificado({ nombres: ['*.impulsov.com'] });
    assert.equal(evaluar(comodin, { nombre: NOMBRE, ahora: AHORA }), null);
  });

  it('menos de 21 días → fallo con los días que quedan y la fecha de vencimiento', () => {
    const motivo = evaluar(certificado({ dias: 20 }), { nombre: NOMBRE, ahora: AHORA });
    assert.match(motivo, /20 días/);
    assert.match(motivo, /21/);
    assert.match(motivo, /2026-12-31/);
  });

  it('vencido → fallo', () => {
    const motivo = evaluar(certificado({ dias: -1 }), { nombre: NOMBRE, ahora: AHORA });
    assert.match(motivo, /venció/i);
  });

  it('el certificado de Railway (*.up.railway.app) → fallo que nombra el host y el riesgo de 526', () => {
    const motivo = evaluar(certificado({ nombres: ['*.up.railway.app'] }), {
      nombre: NOMBRE,
      ahora: AHORA,
    });
    assert.match(motivo, /api\.impulsov\.com/);
    assert.match(motivo, /\*\.up\.railway\.app/);
    assert.match(motivo, /526/);
  });

  it('otro nombre propio también falla', () => {
    const motivo = evaluar(certificado({ nombres: ['api-staging.impulsov.com'] }), {
      nombre: NOMBRE,
      ahora: AHORA,
    });
    assert.match(motivo, /no es válido para api\.impulsov\.com/);
  });

  it('una cadena que no valida (por ejemplo, autofirmado) → fallo con el error de TLS', () => {
    const motivo = evaluar(
      certificado({ autorizado: false, error: 'DEPTH_ZERO_SELF_SIGNED_CERT' }),
      { nombre: NOMBRE, ahora: AHORA },
    );
    assert.match(motivo, /DEPTH_ZERO_SELF_SIGNED_CERT/);
  });

  it('el mínimo de días se puede cambiar', () => {
    const opciones = { nombre: NOMBRE, ahora: AHORA, diasMinimos: 30 };
    assert.match(evaluar(certificado({ dias: 25 }), opciones), /25 días/);
  });
});

describe('comprobar', () => {
  it('se conecta al destino de Railway con SNI = host propio', async () => {
    const llamadas = [];
    const conectar = async (opciones) => {
      llamadas.push(opciones);
      return certificado();
    };
    const resultado = await comprobar({ nombre: NOMBRE, destino: DESTINO, conectar, ahora: AHORA });
    assert.deepEqual(llamadas, [{ host: DESTINO, servername: NOMBRE, port: 443 }]);
    assert.equal(resultado.motivo, null);
    assert.equal(resultado.dias, 60);
  });

  it('un error de conexión es un fallo con su código, no una excepción', async () => {
    const conectar = async () => {
      throw Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' });
    };
    const resultado = await comprobar({ nombre: NOMBRE, destino: DESTINO, conectar, ahora: AHORA });
    assert.match(resultado.motivo, /ECONNREFUSED/);
    assert.match(resultado.motivo, new RegExp(DESTINO.replaceAll('.', '\\.')));
  });
});

describe('destinosDe', () => {
  it('toma de borde.json los CNAME de la API hacia Railway', () => {
    const borde = {
      dns: [
        { nombre: 'www.impulsov.com', tipo: 'AAAA', contenido: '100::' },
        { nombre: 'api.impulsov.com', tipo: 'CNAME', contenido: DESTINO },
        { nombre: 'api-staging.impulsov.com', tipo: 'CNAME', contenido: 's6b2ueep.up.railway.app' },
        { nombre: '_railway-verify.api.impulsov.com', tipo: 'TXT', contenido: 'railway-verify=x' },
      ],
    };
    assert.deepEqual(destinosDe(borde), [
      { nombre: 'api.impulsov.com', destino: DESTINO },
      { nombre: 'api-staging.impulsov.com', destino: 's6b2ueep.up.railway.app' },
    ]);
  });

  it('borde.json real tiene los dos hosts de la API', async () => {
    const { readFile } = await import('node:fs/promises');
    const borde = JSON.parse(await readFile(new URL('./borde.json', import.meta.url), 'utf8'));
    assert.deepEqual(
      destinosDe(borde).map((d) => d.nombre),
      ['api.impulsov.com', 'api-staging.impulsov.com'],
    );
  });
});

describe('ejecutar', () => {
  const borde = {
    dns: [
      { nombre: 'api.impulsov.com', tipo: 'CNAME', contenido: DESTINO },
      { nombre: 'api-staging.impulsov.com', tipo: 'CNAME', contenido: 's6b2ueep.up.railway.app' },
    ],
  };

  it('sale con 0 y una línea ✓ por host si los dos están bien', async () => {
    const lineas = [];
    const codigo = await ejecutar([], {
      borde,
      ahora: AHORA,
      conectar: async ({ servername }) => certificado({ nombres: [servername] }),
      log: (l) => lineas.push(l),
    });
    assert.equal(codigo, 0);
    assert.equal(lineas.filter((l) => l.startsWith('✓')).length, 2);
  });

  it('sale con 1 si un host falla, y la línea dice cuál y por qué', async () => {
    const lineas = [];
    const codigo = await ejecutar([], {
      borde,
      ahora: AHORA,
      conectar: async ({ servername }) =>
        servername === 'api-staging.impulsov.com'
          ? certificado({ nombres: ['*.up.railway.app'] })
          : certificado({ nombres: [servername] }),
      log: (l) => lineas.push(l),
    });
    assert.equal(codigo, 1);
    const fallo = lineas.find((l) => l.startsWith('✗'));
    assert.match(fallo, /api-staging\.impulsov\.com/);
    assert.match(fallo, /526/);
  });
});
