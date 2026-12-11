import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import type { z } from '../../shared/validacion/zod';
import { Aviso } from '../../shared/ui/Aviso';
import { Casilla } from '../../shared/ui/campos/Casilla';
import { CampoSelect } from '../../shared/ui/campos/CampoSelect';
import { CampoTexto } from '../../shared/ui/campos/CampoTexto';
import type { OpcionCarrera } from '../catalogo/api';
import type { Perfil } from './api';
import {
  esquemaCarreraSeccion,
  esquemaColegioSeccion,
  esquemaPreferenciasSeccion,
  esquemaSobreTi,
} from './esquemas';
import { SeccionPerfil } from './SeccionPerfil';
import { useGuardarSeccion } from './useGuardarSeccion';
import estilos from './perfil.module.css';

interface SeccionProps {
  perfil: Perfil;
}

const pendientesDe = (perfil: Perfil, campos: readonly string[]) =>
  perfil.avance.faltantes.filter((f) => campos.includes(f)).length;

// --- Sobre ti ---
type EntradaSobreTi = z.input<typeof esquemaSobreTi>;
const valoresSobreTi = (p: Perfil): EntradaSobreTi => ({
  nombres: p.nombres ?? '',
  apellidos: p.apellidos ?? '',
});

export function SeccionSobreTi({ perfil }: SeccionProps) {
  const formulario = useForm<EntradaSobreTi, unknown, z.output<typeof esquemaSobreTi>>({
    resolver: zodResolver(esquemaSobreTi),
    defaultValues: valoresSobreTi(perfil),
  });
  const seccion = useGuardarSeccion(formulario, ['nombres', 'apellidos'], valoresSobreTi);
  const { errors } = formulario.formState;

  return (
    <SeccionPerfil
      id="sobre-ti"
      titulo="Sobre ti"
      pendientes={pendientesDe(perfil, ['nombres', 'apellidos'])}
      onGuardar={formulario.handleSubmit(seccion.guardar)}
      guardando={seccion.guardando}
      guardada={seccion.guardada}
      errorGeneral={seccion.errorGeneral}
      onReintentar={seccion.reintentar}
    >
      <CampoTexto
        etiqueta="Nombres"
        autoComplete="given-name"
        autoCapitalize="words"
        error={errors.nombres?.message}
        {...formulario.register('nombres')}
      />
      <CampoTexto
        etiqueta="Apellidos"
        autoComplete="family-name"
        autoCapitalize="words"
        error={errors.apellidos?.message}
        {...formulario.register('apellidos')}
      />
      {perfil.anioNacimiento !== null && (
        <p className={estilos.dato}>
          Naciste en {perfil.anioNacimiento}. Este dato no se puede cambiar.
        </p>
      )}
    </SeccionPerfil>
  );
}

// --- Tu colegio (postulante) ---
type EntradaColegio = z.input<typeof esquemaColegioSeccion>;
const valoresColegio = (p: Perfil): EntradaColegio => ({
  colegioProcedencia: p.colegioProcedencia ?? '',
});

export function SeccionColegio({ perfil }: SeccionProps) {
  const formulario = useForm<EntradaColegio, unknown, z.output<typeof esquemaColegioSeccion>>({
    resolver: zodResolver(esquemaColegioSeccion),
    defaultValues: valoresColegio(perfil),
  });
  const seccion = useGuardarSeccion(formulario, ['colegioProcedencia'], valoresColegio);

  return (
    <SeccionPerfil
      id="tu-colegio"
      titulo="Tu colegio"
      pendientes={pendientesDe(perfil, ['colegioProcedencia'])}
      onGuardar={formulario.handleSubmit(seccion.guardar)}
      guardando={seccion.guardando}
      guardada={seccion.guardada}
      errorGeneral={seccion.errorGeneral}
      onReintentar={seccion.reintentar}
    >
      <CampoTexto
        etiqueta="Nombre de tu colegio"
        ayuda="El colegio donde terminas o terminaste la secundaria."
        autoComplete="organization"
        error={formulario.formState.errors.colegioProcedencia?.message}
        {...formulario.register('colegioProcedencia')}
      />
    </SeccionPerfil>
  );
}

// --- Tu carrera (estudiante) ---
type EntradaCarrera = z.input<typeof esquemaCarreraSeccion>;
const valoresCarrera = (p: Perfil): EntradaCarrera => ({
  carreraId: p.carrera?.id ?? '',
  ciclo: p.ciclo === null ? '' : String(p.ciclo),
});

interface SeccionCarreraProps extends SeccionProps {
  carreras: OpcionCarrera[] | undefined;
  cargandoCarreras: boolean;
  errorCarreras: boolean;
  onReintentarCarreras: () => void;
}

/** Selector de carrera y ciclo, compartido con el diálogo para pasar a estudiante. */
export function OpcionesCarrera({ carreras }: { carreras: OpcionCarrera[] }) {
  return (
    <>
      <option value="">Elige tu carrera</option>
      {carreras.map((c) => (
        <option key={c.id} value={c.id}>
          {c.nombre}
        </option>
      ))}
    </>
  );
}

export function SeccionCarrera({
  perfil,
  carreras,
  cargandoCarreras,
  errorCarreras,
  onReintentarCarreras,
}: SeccionCarreraProps) {
  const formulario = useForm<EntradaCarrera, unknown, z.output<typeof esquemaCarreraSeccion>>({
    resolver: zodResolver(esquemaCarreraSeccion),
    defaultValues: valoresCarrera(perfil),
  });
  const seccion = useGuardarSeccion(formulario, ['carreraId', 'ciclo'], valoresCarrera);
  const { errors } = formulario.formState;

  return (
    <SeccionPerfil
      id="tu-carrera"
      titulo="Tu carrera"
      pendientes={pendientesDe(perfil, ['carreraId', 'ciclo'])}
      onGuardar={formulario.handleSubmit(seccion.guardar)}
      guardando={seccion.guardando}
      guardada={seccion.guardada}
      errorGeneral={seccion.errorGeneral}
      onReintentar={seccion.reintentar}
    >
      {errorCarreras ? (
        <Aviso
          variante="error"
          titulo="No pudimos cargar las carreras. Revisa tu internet e inténtalo otra vez."
          onReintentar={onReintentarCarreras}
        />
      ) : carreras && carreras.length === 0 ? (
        <Aviso variante="vacio" titulo="Todavía no hay carreras para elegir." />
      ) : (
        <CampoSelect
          etiqueta="Carrera"
          disabled={cargandoCarreras}
          error={errors.carreraId?.message}
          {...formulario.register('carreraId')}
        >
          {cargandoCarreras ? (
            <option value={formulario.getValues('carreraId')}>
              {perfil.carrera?.nombre ?? 'Cargando carreras…'}
            </option>
          ) : (
            <OpcionesCarrera carreras={carreras ?? []} />
          )}
        </CampoSelect>
      )}
      <CampoTexto
        etiqueta="Ciclo"
        ayuda="Del 1 al 12."
        inputMode="numeric"
        maxLength={2}
        className={estilos.campoCorto}
        error={errors.ciclo?.message}
        {...formulario.register('ciclo')}
      />
    </SeccionPerfil>
  );
}

// --- Preferencias ---
type EntradaPreferencias = z.input<typeof esquemaPreferenciasSeccion>;
const valoresPreferencias = (p: Perfil): EntradaPreferencias => ({
  modalidad: p.preferencias?.modalidad ?? '',
  sede: p.preferencias?.sede ?? '',
  notificaciones: p.preferencias?.notificaciones ?? false,
});

export function SeccionPreferencias({ perfil }: SeccionProps) {
  const formulario = useForm<
    EntradaPreferencias,
    unknown,
    z.output<typeof esquemaPreferenciasSeccion>
  >({
    resolver: zodResolver(esquemaPreferenciasSeccion),
    defaultValues: valoresPreferencias(perfil),
  });
  const seccion = useGuardarSeccion(
    formulario,
    ['modalidad', 'sede', 'notificaciones'],
    valoresPreferencias,
  );
  const { errors } = formulario.formState;

  return (
    <SeccionPerfil
      id="preferencias"
      titulo="Preferencias"
      pendientes={pendientesDe(perfil, ['preferencias'])}
      onGuardar={formulario.handleSubmit((preferencias) => seccion.guardar({ preferencias }))}
      guardando={seccion.guardando}
      guardada={seccion.guardada}
      errorGeneral={seccion.errorGeneral}
      onReintentar={seccion.reintentar}
    >
      <CampoSelect
        etiqueta="¿Cómo prefieres estudiar?"
        error={errors.modalidad?.message}
        {...formulario.register('modalidad')}
      >
        <option value="">Elige una opción</option>
        <option value="presencial">Presencial</option>
        <option value="semipresencial">Semipresencial</option>
        <option value="sin_preferencia">Me da igual</option>
      </CampoSelect>
      <CampoSelect
        etiqueta="¿Dónde te gustaría estudiar?"
        error={errors.sede?.message}
        {...formulario.register('sede')}
      >
        <option value="">Elige una opción</option>
        <option value="huamanga">En Huamanga</option>
        <option value="otra">En otra sede</option>
        <option value="sin_preferencia">Me da igual</option>
      </CampoSelect>
      <Casilla {...formulario.register('notificaciones')}>
        Quiero recibir avisos de actividades y oportunidades
      </Casilla>
    </SeccionPerfil>
  );
}
