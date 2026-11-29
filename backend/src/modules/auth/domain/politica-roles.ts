import { type Rol, TODOS_LOS_ROLES } from '../../../shared/auth/tipos';

/** Los cuatro roles del sistema (FR-018); es la misma lista que usan los `@Roles` de las rutas. */
export const ROLES_TODOS: readonly Rol[] = TODOS_LOS_ROLES;

/** Roles que una persona puede elegir al registrarse; el personal lo crea un administrador (FR-019). */
export const rolesRegistrables = ['postulante', 'estudiante'] as const satisfies readonly Rol[];
export type RolRegistrable = (typeof rolesRegistrables)[number];

export function esRolRegistrable(rol: string): rol is RolRegistrable {
  return (rolesRegistrables as readonly string[]).includes(rol);
}

/** Cambios de rol que puede hacer la propia persona: solo "ya ingresé, ahora soy estudiante". */
const TRANSICIONES: ReadonlyMap<Rol, readonly Rol[]> = new Map([['postulante', ['estudiante']]]);

export function puedeTransicionar(desde: Rol, hacia: Rol): boolean {
  return TRANSICIONES.get(desde)?.includes(hacia) ?? false;
}
