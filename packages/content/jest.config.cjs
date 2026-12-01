/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/src', '<rootDir>/test'],
  collectCoverageFrom: ['src/**/*.ts'],
  coverageReporters: ['text-summary', 'lcov'],
  // Content is shared by app and server: keep it at 100 % like game-core.
  coverageThreshold: { global: { statements: 100, branches: 100, functions: 100, lines: 100 } },
};
