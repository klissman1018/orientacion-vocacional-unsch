#!/usr/bin/env node
// Resumen de la prueba de carga (F02 T100/T103) a partir de los JSON de `k6 --summary-export`.
// Imprime en Markdown, para $GITHUB_STEP_SUMMARY y para docs/operacion/carga-500.md, el p95 de
// cada métrica con umbral y si se cumple. Solo métricas: ningún correo ni dato personal.
//
//   node infra/carga/resumen.mjs resultados/auth.json resultados/catalogo.json
//
// Sale con 1 si algún umbral no se cumple o si falta un archivo.

import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { pathToFileURL } from 'node:url';

const COMPARAR = {
  '<': (a, b) => a < b,
  '<=': (a, b) => a <= b,
  '>': (a, b) => a > b,
  '>=': (a, b) => a >= b,
};

/** Evalúa un umbral de k6 como `p(95)<1000` o `rate<0.01` sobre la métrica exportada. */
export function evaluarUmbral(expresion, metrica) {
  const m = /^\s*(p\(\d+(?:\.\d+)?\)|rate|avg|med|min|max|value)\s*(<=|>=|<|>)\s*([\d.]+)\s*$/.exec(
    expresion,
  );
  if (!m) return { valor: undefined, cumple: undefined };
  const [, estadistica, operador, limite] = m;
  const valor = estadistica === 'rate' ? metrica.value : metrica[estadistica];
  if (typeof valor !== 'number') return { valor: undefined, cumple: undefined };
  return { valor, cumple: COMPARAR[operador](valor, Number(limite)) };
}

/** Métricas de tiempo de k6 (en ms): las `*_duration` y las fases de `http_req_*`. */
const ES_TIEMPO =
  /(?:^|_)duration(?:\{|$)|^http_req_(?:blocked|connecting|tls_handshaking|sending|waiting|receiving)(?:\{|$)/;

/**
 * Valor para mostrar: % en las tasas, ms solo en las métricas de tiempo y el número tal cual en
 * las demás (por ejemplo, `login_restantes`, que cuenta inicios de sesión que quedan).
 */
const formato = (valor, expresion, metrica) => {
  if (valor === undefined) return '–';
  if (/^rate|^value/.test(expresion.trim())) return `${(valor * 100).toFixed(2)} %`;
  if (ES_TIEMPO.test(metrica)) return `${Math.round(valor)} ms`;
  return Number.isInteger(valor) ? String(valor) : valor.toFixed(2);
};

/** Filas `{ archivo, metrica, umbral, valor, cumple }` de todas las métricas con umbral. */
export function filas(nombre, exportado) {
  const resultado = [];
  for (const [metrica, datos] of Object.entries(exportado.metrics ?? {})) {
    for (const umbral of Object.keys(datos.thresholds ?? {})) {
      const { valor, cumple } = evaluarUmbral(umbral, datos);
      resultado.push({
        archivo: nombre,
        metrica,
        umbral,
        valor: formato(valor, umbral, metrica),
        cumple,
      });
    }
  }
  return resultado.sort((a, b) => a.metrica.localeCompare(b.metrica));
}

/** Checks con algún fallo (de `root_group` y sus grupos): `{ archivo, check, passes, fails }`. */
export function checksFallidos(nombre, exportado) {
  const resultado = [];
  const recorrer = (grupo) => {
    for (const c of Object.values(grupo?.checks ?? {})) {
      if (c.fails > 0)
        resultado.push({ archivo: nombre, check: c.name, passes: c.passes, fails: c.fails });
    }
    for (const g of Object.values(grupo?.groups ?? {})) recorrer(g);
  };
  recorrer(exportado.root_group);
  return resultado;
}

export function markdownChecks(fallidos) {
  const lineas = [
    '',
    '**Checks con fallos** (el detalle de status y origen está en el log del paso k6, líneas `[fallo]`)',
    '',
    '| Prueba | Check | Bien | Mal | % mal |',
    '|---|---|---|---|---|',
  ];
  for (const f of fallidos) {
    const pct = ((f.fails / (f.passes + f.fails)) * 100).toFixed(1);
    lineas.push(`| ${f.archivo} | ${f.check} | ${f.passes} | ${f.fails} | ${pct} % |`);
  }
  return lineas.join('\n');
}

export function markdown(todas) {
  const lineas = ['| Prueba | Métrica | Umbral | Valor | ¿Cumple? |', '|---|---|---|---|---|'];
  for (const f of todas) {
    const marca = f.cumple === undefined ? '?' : f.cumple ? '✅' : '❌';
    lineas.push(`| ${f.archivo} | \`${f.metrica}\` | \`${f.umbral}\` | ${f.valor} | ${marca} |`);
  }
  return lineas.join('\n');
}

export function ejecutar(
  archivos,
  { leer = (p) => readFileSync(p, 'utf8'), imprimir = console.log } = {},
) {
  if (archivos.length === 0) {
    imprimir('Uso: node infra/carga/resumen.mjs <summary-export.json>…');
    return 1;
  }
  const todas = [];
  const fallidos = [];
  let faltan = 0;
  for (const archivo of archivos) {
    let texto;
    try {
      texto = leer(archivo);
    } catch {
      faltan += 1;
      imprimir(`- Sin resultados de \`${basename(archivo)}\` (k6 no llegó a terminar).`);
      continue;
    }
    const exportado = JSON.parse(texto);
    todas.push(...filas(basename(archivo, '.json'), exportado));
    fallidos.push(...checksFallidos(basename(archivo, '.json'), exportado));
  }
  if (todas.length > 0) imprimir(markdown(todas));
  if (fallidos.length > 0) imprimir(markdownChecks(fallidos));
  return faltan > 0 || todas.some((f) => f.cumple !== true) ? 1 : 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = ejecutar(process.argv.slice(2));
}
