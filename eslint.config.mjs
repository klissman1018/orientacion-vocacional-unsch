// @ts-check
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import prettier from 'eslint-config-prettier';
import globals from 'globals';

/** Capas internas de un módulo del backend (docs/04 §2). Solo `index.ts` es público. */
const CAPAS = ['api', 'application', 'domain', 'infrastructure', 'jobs'];

/** Módulos que F01 crea; se suman los que existan en disco para no olvidar los nuevos. */
const MODULOS_CONOCIDOS = ['auth', 'catalogo', 'administracion'];

function leerModulos() {
  try {
    const dir = fileURLToPath(new URL('./backend/src/modules', import.meta.url));
    const enDisco = readdirSync(dir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name);
    return [...new Set([...MODULOS_CONOCIDOS, ...enDisco])];
  } catch {
    return MODULOS_CONOCIDOS;
  }
}

const MODULOS = leerModulos();

/** Patrones que impiden entrar a las capas internas de otro módulo. */
function patronesOtrosModulos(modulo) {
  return MODULOS.filter((m) => m !== modulo).map((otro) => ({
    group: CAPAS.flatMap((capa) => [`**/${otro}/${capa}`, `**/${otro}/${capa}/**`]),
    message: `El módulo "${modulo}" solo puede usar "${otro}" a través de su index.ts (principio I).`,
  }));
}

const PATRON_DOMINIO_PURO = {
  group: ['@nestjs/*', '@prisma/*'],
  message: 'La capa domain/ no depende de frameworks ni de Prisma (principio I).',
};

/** Una entrada por módulo y otra para su domain/: en flat config la regla no se fusiona, se reemplaza. */
const fronterasDeModulos = MODULOS.flatMap((modulo) => [
  {
    files: [`backend/src/modules/${modulo}/**/*.ts`],
    rules: {
      'no-restricted-imports': ['error', { patterns: patronesOtrosModulos(modulo) }],
    },
  },
  {
    files: [`backend/src/modules/${modulo}/domain/**/*.ts`],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [...patronesOtrosModulos(modulo), PATRON_DOMINIO_PURO] },
      ],
    },
  },
]);

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/dist-worker/**',
      '**/build/**',
      '**/coverage/**',
      '**/playwright-report/**',
      '**/test-results/**',
      '**/*.min.js',
      'backend/prisma/migrations/**',
      '.specify/**',
      '.claude/**',
      '.agents/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
      eqeqeq: ['error', 'always'],
      'no-console': ['warn', { allow: ['warn', 'error'] }],
    },
  },
  // Backend, scripts y archivos de configuración: entorno Node.
  {
    files: ['backend/**/*.ts', 'tests/**/*.{js,ts}', '*.{js,mjs,cjs}', 'frontend/*.config.ts'],
    languageOptions: { globals: { ...globals.node } },
  },
  {
    files: ['backend/**/*.ts'],
    rules: {
      // NestJS usa clases decoradas con constructor vacío para la inyección.
      '@typescript-eslint/no-extraneous-class': 'off',
      // Los metadatos de decoradores necesitan importaciones de valor, no solo de tipo.
      '@typescript-eslint/consistent-type-imports': 'off',
    },
  },
  {
    files: ['backend/scripts/**/*.ts', 'backend/prisma/**/*.ts'],
    rules: { 'no-console': 'off' },
  },
  // Scripts de verificación (docker/ y tests/validacion/, en Node): su salida es el informe.
  {
    files: ['docker/**/*.mjs', 'tests/validacion/**/*.mjs'],
    languageOptions: { globals: { ...globals.node } },
    rules: { 'no-console': 'off' },
  },
  // Scripts de infraestructura (infra/, Node 22 ESM sin dependencias): CLI con salida por consola.
  {
    files: ['infra/**/*.mjs'],
    languageOptions: { globals: { ...globals.node } },
    rules: { 'no-console': 'off' },
  },
  // Pruebas de carga: corren en k6 (no en Node), con sus propias variables globales.
  {
    files: ['tests/k6/**/*.js'],
    languageOptions: { globals: { __ENV: 'readonly', __VU: 'readonly', __ITER: 'readonly' } },
  },
  // Frontend: navegador + reglas de hooks de React.
  {
    files: ['frontend/src/**/*.{ts,tsx}', 'frontend/e2e/**/*.ts'],
    languageOptions: { globals: { ...globals.browser } },
  },
  // Zod se importa desde shared/validacion/zod.ts, que lo configura sin eval para la CSP (T066).
  {
    files: ['frontend/src/**/*.{ts,tsx}'],
    ignores: ['frontend/src/shared/validacion/zod.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'zod',
              message: 'Importa z desde shared/validacion/zod (configurado sin eval para la CSP).',
              allowTypeImports: true,
            },
          ],
        },
      ],
    },
  },
  // En las E2E, la consola es parte del informe (por ejemplo, la duración del registro).
  {
    files: ['frontend/e2e/**/*.ts'],
    rules: { 'no-console': 'off' },
  },
  {
    files: ['frontend/src/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: reactHooks.configs.recommended.rules,
  },
  ...fronterasDeModulos,
  // Siempre al final: desactiva las reglas de estilo que resuelve Prettier.
  prettier,
);
