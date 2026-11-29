/** Avance del perfil (FR-026). Se calcula en el dominio; no se guarda. */
export type RolUsuario = 'postulante' | 'estudiante' | 'orientador' | 'administrador';

export type CampoAvance =
  'nombres' | 'apellidos' | 'colegioProcedencia' | 'carreraId' | 'ciclo' | 'preferencias';

export interface PreferenciasParaAvance {
  modalidad?: string | null;
  sede?: string | null;
  notificaciones?: boolean | null;
}

export interface PerfilParaAvance {
  nombres?: string | null;
  apellidos?: string | null;
  colegioProcedencia?: string | null;
  carreraId?: string | null;
  ciclo?: number | null;
  preferencias?: PreferenciasParaAvance | null;
}

export interface AvancePerfil {
  porcentaje: number;
  faltantes: CampoAvance[];
}

/** Campos que cuentan por rol, en el orden en que se muestran (data-model, *Avance del perfil*). */
const CAMPOS_POR_ROL: Partial<Record<RolUsuario, readonly CampoAvance[]>> = {
  postulante: ['nombres', 'apellidos', 'colegioProcedencia', 'preferencias'],
  estudiante: ['nombres', 'apellidos', 'carreraId', 'ciclo', 'preferencias'],
};

const tieneTexto = (valor: string | null | undefined): boolean =>
  typeof valor === 'string' && valor.trim().length > 0;

function estaCompleto(campo: CampoAvance, perfil: PerfilParaAvance): boolean {
  switch (campo) {
    case 'ciclo':
      return typeof perfil.ciclo === 'number';
    case 'preferencias':
      // Completas si tienen modalidad y sede; `notificaciones` es un interruptor y no cuenta.
      return tieneTexto(perfil.preferencias?.modalidad) && tieneTexto(perfil.preferencias?.sede);
    default:
      return tieneTexto(perfil[campo]);
  }
}

/** `{ porcentaje, faltantes }` para postulante y estudiante; `null` para orientador y administrador. */
export function calcularAvance(rol: RolUsuario, perfil: PerfilParaAvance): AvancePerfil | null {
  const campos = CAMPOS_POR_ROL[rol];
  if (!campos) return null;

  const faltantes = campos.filter((campo) => !estaCompleto(campo, perfil));
  const completos = campos.length - faltantes.length;
  return { porcentaje: Math.round((completos / campos.length) * 100), faltantes };
}
