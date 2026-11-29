import { vaciarUsuarios } from './preparar-bd';

/** globalTeardown de Playwright: al terminar, la base E2E queda sin las cuentas de prueba. */
export default function limpiarBaseE2E(): void {
  vaciarUsuarios();
}
