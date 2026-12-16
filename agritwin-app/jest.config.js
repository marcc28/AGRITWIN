process.env.EXPO_PUBLIC_API_URL =
  process.env.EXPO_PUBLIC_API_URL || 'http://localhost:8000';

module.exports = {
  preset: 'jest-expo',

  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],

  transform: {
    'three/build/three\\.core\\.js$': '<rootDir>/__mocks__/threeTransformer.js',
  },
  transformIgnorePatterns: [
    '/node_modules/(?!(.pnpm|react-native|@react-native|@react-native-community|expo|@expo|@expo-google-fonts|react-navigation|@react-navigation|@sentry/react-native|native-base|three/build/three\\.core\\.js))',
    '/node_modules/react-native-reanimated/plugin/',
  ],

  testMatch: [
    '<rootDir>/__tests__/**/*.test.ts',
    '<rootDir>/__tests__/**/*.test.tsx',
  ],

  moduleNameMapper: {
    '^@/global\\.css$': '<rootDir>/__mocks__/styleMock.js',
    '^@expo/vector-icons$': '<rootDir>/__mocks__/vectorIcons.js',
    '^@/(.*)$': '<rootDir>/src/$1',
    '^@assets/(.*)$': '<rootDir>/assets/$1',
  },
};
