/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  roots: ['<rootDir>/app', '<rootDir>/src', '<rootDir>/test'],
  setupFilesAfterEnv: ['<rootDir>/test/setup.ts'],
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
  // Workspace packages ship TypeScript sources, so they must be transformed too.
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@supabase/.*|react-native-svg|react-native-qrcode-svg|zustand|standard-navigation|@bokstavsjakt/.*)',
  ],
  collectCoverageFrom: [
    'app/**/*.{ts,tsx}',
    'src/**/*.{ts,tsx}',
    '!**/*.test.{ts,tsx}',
    '!**/*.d.ts',
  ],
  coverageReporters: ['text-summary', 'lcov'],
  // NFR-MAINT-2: app code ≥ 95 %. Exclusions only via inline `istanbul ignore` with a reason.
  coverageThreshold: { global: { statements: 95, branches: 95, functions: 95, lines: 95 } },
};
