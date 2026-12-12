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

const formato = (valor, expresion) =>
  valor === undefined
    ? '–'
    : /^rate|^value/.test(expresion.trim())
      ? `${(valor * 100).toFixed(2)} %`
      : `${Math.round(valor)} ms`;

/** Filas `{ archivo, metrica, umbral, valor, cumple }` de todas las métricas con umbral. */
export function filas(nombre, exportado) {
  const resultado = [];
  for (const [metrica, datos] of Object.entries(exportado.metrics ?? {})) {
    for (const umbral of Object.keys(datos.thresholds ?? {})) {
      const { valor, cumple } = evaluarUmbral(umbral, datos);
      resultado.push({ archivo: nombre, metrica, umbral, valor: formato(valor, umbral), cumple });
    }
  }
  return resultado.sort((a, b) => a.metrica.localeCompare(b.metrica));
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
    todas.push(...filas(basename(archivo, '.json'), JSON.parse(texto)));
  }
  if (todas.length > 0) imprimir(markdown(todas));
  return faltan > 0 || todas.some((f) => f.cumple !== true) ? 1 : 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = ejecutar(process.argv.slice(2));
}
