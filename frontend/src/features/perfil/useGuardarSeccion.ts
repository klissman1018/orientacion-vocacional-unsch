import { useEffect, useRef, useState } from 'react';
import type { FieldValues, Path, UseFormReset, UseFormSetError } from 'react-hook-form';
import { mensajeDeError } from '../../shared/errores/mensajes';
import { ErrorApi } from '../../shared/http/problema';
import { type CambiosPerfil, type Perfil, useActualizarPerfil } from './api';

export interface GuardarSeccion<TForm extends FieldValues> {
  guardar: (cambios: CambiosPerfil) => void;
  guardando: boolean;
  guardada: boolean;
  errorGeneral: string | null;
  reintentar?: () => void;
  /** Para `formulario.reset` tras guardar: los valores del formulario desde el perfil guardado. */
  valoresDesde: (perfil: Perfil) => TForm;
}

/**
 * Guarda una sección del perfil con su propio estado. Un 422 de un campo de esta sección se
 * muestra junto al campo y **no** borra lo escrito; cualquier otro error va arriba del botón.
 */
export function useGuardarSeccion<TForm extends FieldValues>(
  formulario: {
    reset: UseFormReset<TForm>;
    setError: UseFormSetError<TForm>;
    formState: { isDirty: boolean };
  },
  campos: readonly Path<TForm>[],
  valoresDesde: (perfil: Perfil) => TForm,
): GuardarSeccion<TForm> {
  const mutacion = useActualizarPerfil();
  const [guardada, setGuardada] = useState(false);
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);
  const ultimo = useRef<CambiosPerfil | null>(null);
  const { isDirty } = formulario.formState;

  // "Guardado" desaparece en cuanto la persona vuelve a editar la sección.
  useEffect(() => {
    if (isDirty) setGuardada(false);
  }, [isDirty]);

  const guardar = (cambios: CambiosPerfil) => {
    ultimo.current = cambios;
    setErrorGeneral(null);
    setGuardada(false);
    mutacion.mutate(cambios, {
      onSuccess: (perfil) => {
        formulario.reset(valoresDesde(perfil));
        setGuardada(true);
      },
      onError: (error) => {
        if (error instanceof ErrorApi) {
          const propios = error.errors.filter((e) => campos.includes(e.campo as Path<TForm>));
          if (propios.length > 0) {
            propios.forEach(({ campo, mensaje }, i) =>
              formulario.setError(
                campo as Path<TForm>,
                { message: mensaje },
                { shouldFocus: i === 0 },
              ),
            );
            return;
          }
        }
        setErrorGeneral(mensajeDeError(error));
      },
    });
  };

  const transitorio = mutacion.error instanceof ErrorApi && mutacion.error.esTransitorio;

  return {
    guardar,
    guardando: mutacion.isPending,
    guardada,
    errorGeneral,
    reintentar: transitorio && ultimo.current ? () => guardar(ultimo.current!) : undefined,
    valoresDesde,
  };
}
