/**
 * Reintento de `prisma migrate deploy` cuando la base todavía no acepta conexiones (F02, T031).
 *
 * En staging, PostgreSQL es *Serverless* en Railway: si está dormido, el comando previo al
 * despliegue falla con P1001 ("Can't reach database server") antes de que la base despierte.
 * Solo P1001 se reintenta, con esperas crecientes y un tope de tiempo total; cualquier otro error
 * (una migración que falla, un esquema inconsistente, credenciales) falla en el acto, porque
 * reintentarlo no lo arregla y retrasaría el aviso.
 */

/** Resultado de una ejecución del CLI de Prisma: código de salida y salida combinada. */
export interface ResultadoMigracion {
  codigo: number;
  salida: string;
}

export interface DependenciasReintento {
  /** Ejecuta `prisma migrate deploy` una vez, mostrando su salida, y devuelve el resultado. */
  ejecutar: () => Promise<ResultadoMigracion>;
  esperar: (ms: number) => Promise<void>;
  ahora: () => number;
  log: (mensaje: string) => void;
}

export interface OpcionesReintento {
  /** Tiempo total máximo desde el primer intento, en ms. */
  esperaMaximaMs: number;
  /** Esperas entre intentos, en ms; la última se repite. */
  esperasMs: readonly number[];
}

export const OPCIONES_REINTENTO: OpcionesReintento = {
  esperaMaximaMs: 180_000,
  esperasMs: [2_000, 4_000, 8_000, 15_000, 30_000],
};

/** La base no responde todavía: el único error que se reintenta. */
export function esBaseInalcanzable(salida: string): boolean {
  return /\bP1001\b/.test(salida);
}

/** Devuelve el código de salida final: 0 si las migraciones quedaron aplicadas. */
export async function migrarConReintento(
  dep: DependenciasReintento,
  opciones: OpcionesReintento = OPCIONES_REINTENTO,
): Promise<number> {
  const inicio = dep.ahora();
  for (let intento = 1; ; intento++) {
    const { codigo, salida } = await dep.ejecutar();
    if (codigo === 0) {
      if (intento > 1) dep.log(`Migraciones aplicadas en el intento ${intento}.`);
      return 0;
    }
    if (!esBaseInalcanzable(salida)) {
      dep.log(`prisma migrate deploy falló (código ${codigo}) con un error que no se reintenta.`);
      return codigo;
    }
    const espera = opciones.esperasMs[Math.min(intento - 1, opciones.esperasMs.length - 1)];
    const transcurrido = dep.ahora() - inicio;
    if (transcurrido + espera > opciones.esperaMaximaMs) {
      dep.log(
        `La base sigue sin responder (P1001) tras ${intento} intentos y ` +
          `${Math.round(transcurrido / 1000)} s. Se abandona.`,
      );
      return codigo;
    }
    dep.log(
      `La base no responde todavía (P1001, intento ${intento}); ` +
        `se reintenta en ${espera / 1000} s.`,
    );
    await dep.esperar(espera);
  }
}
