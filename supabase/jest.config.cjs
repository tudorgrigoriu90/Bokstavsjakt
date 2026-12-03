/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  globalSetup: '<rootDir>/tests/global-setup.ts',
  globalTeardown: '<rootDir>/tests/global-teardown.ts',
  // SQL is covered by "every RPC has a test for each error code" (tests/rpc-coverage.test.ts);
  // the TypeScript helpers and the Edge Function logic (functions/_shared) must stay at 100 %. The global setup/teardown files are thin glue
  // around helpers that the harness self-tests exercise directly.
  collectCoverageFrom: ['tests/helpers/**/*.ts', 'functions/_shared/**/*.ts'],
  coverageReporters: ['text-summary', 'lcov'],
  coverageThreshold: { global: { statements: 100, branches: 100, functions: 100, lines: 100 } },
  testTimeout: 60000,
};
