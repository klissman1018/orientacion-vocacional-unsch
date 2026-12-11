import { z } from '../../shared/validacion/zod';
import {
  esquemaCarreraId,
  esquemaCiclo,
  esquemaColegio,
  esquemaNombres,
  MENSAJES,
} from '../../shared/validacion/reglas';

/**
 * Campo de texto opcional del perfil: vacío (o solo espacios) significa "borrar" y se envía como
 * `null`; si tiene algo, debe cumplir la regla compartida con el backend (research R-15).
 */
function textoOpcional<T>(esquema: z.ZodType<T>) {
  return z.string().transform((valor, ctx): T | null => {
    const limpio = valor.trim();
    if (limpio === '') return null;
    const resultado = esquema.safeParse(limpio);
    if (!resultado.success) {
      ctx.addIssue({ code: 'custom', message: resultado.error.issues[0]?.message ?? '' });
      return z.NEVER;
    }
    return resultado.data;
  });
}

export const esquemaSobreTi = z.object({
  nombres: textoOpcional(esquemaNombres),
  apellidos: textoOpcional(esquemaNombres),
});

export const esquemaColegioSeccion = z.object({
  colegioProcedencia: textoOpcional(esquemaColegio),
});

export const esquemaCarreraSeccion = z.object({
  carreraId: textoOpcional(esquemaCarreraId),
  ciclo: z.string().transform((valor, ctx): number | null => {
    const limpio = valor.trim();
    if (limpio === '') return null;
    const resultado = esquemaCiclo.safeParse(/^\d+$/.test(limpio) ? Number(limpio) : Number.NaN);
    if (!resultado.success) {
      ctx.addIssue({ code: 'custom', message: MENSAJES.ciclo });
      return z.NEVER;
    }
    return resultado.data;
  }),
});

const MENSAJE_OPCION = 'Elige una opción de la lista.';

/** Las preferencias se guardan completas: o las dos elecciones, o ninguna (se borran). */
export const esquemaPreferenciasSeccion = z
  .object({
    modalidad: z.enum(['', 'presencial', 'semipresencial', 'sin_preferencia']),
    sede: z.enum(['', 'huamanga', 'otra', 'sin_preferencia']),
    notificaciones: z.boolean(),
  })
  .superRefine(({ modalidad, sede }, ctx) => {
    if (modalidad === '' && sede !== '') {
      ctx.addIssue({ code: 'custom', path: ['modalidad'], message: MENSAJE_OPCION });
    }
    if (sede === '' && modalidad !== '') {
      ctx.addIssue({ code: 'custom', path: ['sede'], message: MENSAJE_OPCION });
    }
  })
  .transform(({ modalidad, sede, notificaciones }) =>
    modalidad === '' || sede === '' ? null : { modalidad, sede, notificaciones },
  );
