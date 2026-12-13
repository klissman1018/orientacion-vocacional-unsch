/** Tipos comunes de contracts/api-v1.md. */
export type Rol = 'postulante' | 'estudiante' | 'orientador' | 'administrador';
export type EstadoCuenta = 'activa' | 'suspendida' | 'pendiente_eliminacion' | 'anonimizada';
export type TipoDocumentoLegal = 'terminos' | 'privacidad';

export interface UsuarioSesionDto {
  id: string;
  email: string;
  rol: Rol;
  universidad: { id: string; slug: string; nombre: string };
  nombres: string | null;
  debeCambiarPassword: boolean;
  /** `versionAceptada`: la última versión que aceptó; `null` si nunca aceptó ninguna. */
  documentosPendientes: {
    tipo: TipoDocumentoLegal;
    version: number;
    versionAceptada: number | null;
  }[];
  /**
   * De 14 a 17 años con una política de privacidad nueva pendiente: al aceptarla debe volver a
   * declarar la autorización de su tutor (FR-012 de F05b).
   */
  requiereTutor: boolean;
  /** `null` para orientador y administrador. */
  perfil: { porcentaje: number; faltantes: string[] } | null;
  /** Solo si la cuenta está pendiente de eliminación. */
  eliminacion: { fechaAnonimizacion: string } | null;
}

export interface SesionDto {
  accessToken: string;
  /** Segundos de vigencia del access token. */
  expiraEn: number;
  usuario: UsuarioSesionDto;
}
