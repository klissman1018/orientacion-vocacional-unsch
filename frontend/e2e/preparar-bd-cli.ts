import prepararBaseE2E from './preparar-bd';

/**
 * Lo ejecuta el `webServer` de la API antes de arrancarla (Playwright levanta los servidores antes
 * del globalSetup): la base E2E debe existir, migrada, sembrada y sin usuarios anteriores.
 */
prepararBaseE2E();
console.log('Base E2E lista.');
