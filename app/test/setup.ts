// Global test setup for the app (jest-expo preset + React Native Testing Library).
// RNTL 14 registers its built-in matchers automatically (toBeOnTheScreen, toHaveTextContent, …).
import mockAsyncStorage from '@react-native-async-storage/async-storage/jest/async-storage-mock';
import mockSafeAreaContext from 'react-native-safe-area-context/jest/mock';

jest.mock('@react-native-async-storage/async-storage', () => mockAsyncStorage);
jest.mock('react-native-safe-area-context', () => mockSafeAreaContext);

afterEach(async () => {
  await mockAsyncStorage.clear();
});
