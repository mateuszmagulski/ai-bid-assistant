/* eslint-disable */
export default {
  displayName: 'api',
  testEnvironment: 'node',
  transform: {
    '^.+\\.ts$': [
      'ts-jest',
      {
        tsconfig: '<rootDir>/tsconfig.spec.json',
        diagnostics: false,
      },
    ],
  },
  moduleNameMapper: {
    // Strip .js extensions from relative imports so Jest can find .ts source files
    '^(\\.{1,2}/.*)\\.js$': '$1',
    // Map @repo/types to its source
    '^@repo/types$': '<rootDir>/../../libs/types/src/index.ts',
  },
  testMatch: ['<rootDir>/src/**/*.test.ts'],
  moduleFileExtensions: ['ts', 'js', 'json'],
  modulePathIgnorePatterns: ['<rootDir>/dist/'],
  testEnvironmentOptions: {
    customExportConditions: ['node', 'require', 'default'],
  },
};
