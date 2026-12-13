// API pública del módulo catalogo: otros módulos solo importan desde aquí (principio I).
export { CatalogoModule } from './catalogo.module';
export { CatalogoFacade } from './application/catalogo.facade';
export type { PerfilRiasecCarrera, UniversidadResumen } from './infrastructure/catalogo.repository';
