import type { Config } from 'jest';

/**
 * Pruebas de integración (Supertest) contra PostgreSQL y Redis reales de docker-compose.test.yml.
 * Se ejecutan en serie porque comparten la misma base de datos.
 */
const config: Config = {
  displayName: 'integration',
  rootDir: '.',
  testEnvironment: 'node',
  moduleFileExtensions: ['ts', 'js', 'json'],
  testMatch: ['<rootDir>/test/**/*.e2e-spec.ts'],
  transform: { '^.+\\.ts$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.json' }] },
  setupFiles: ['reflect-metadata'],
  maxWorkers: 1,
  globalSetup: '<rootDir>/test/setup-integracion.ts',
  testTimeout: 30_000,
};

export default config;
