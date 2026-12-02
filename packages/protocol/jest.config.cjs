/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/src', '<rootDir>/test'],
  collectCoverageFrom: ['src/**/*.ts'],
  coverageReporters: ['text-summary', 'lcov'],
  // NFR-MAINT-2: the shared contract stays at 100 %.
  coverageThreshold: { global: { statements: 100, branches: 100, functions: 100, lines: 100 } },
};
