// Global test setup for the app (jest-expo preset + React Native Testing Library).
// RNTL 14 registers its built-in matchers automatically (toBeOnTheScreen, toHaveTextContent, …).
import type React from 'react';
import type * as ReactNative from 'react-native';
import mockAsyncStorage from '@react-native-async-storage/async-storage/jest/async-storage-mock';
import mockSafeAreaContext from 'react-native-safe-area-context/jest/mock';
import mockNetInfo from '@react-native-community/netinfo/jest/netinfo-mock';

jest.mock('@react-native-async-storage/async-storage', () => mockAsyncStorage);
jest.mock('react-native-safe-area-context', () => mockSafeAreaContext);
jest.mock('@react-native-community/netinfo', () => mockNetInfo);
// RevenueCat (BJ-261): native SDK replaced by mocks; purchase tests use the fake service.
// expo-audio (BJ-333): native players replaced by inert mocks.
jest.mock('expo-audio', () => ({
  setAudioModeAsync: jest.fn(async () => undefined),
  createAudioPlayer: jest.fn(() => ({
    play: jest.fn(),
    seekTo: jest.fn(async () => undefined),
    release: jest.fn(),
  })),
}));

// expo-file-system / expo-sharing (BJ-252): an in-memory file and a share sheet that resolves.
jest.mock('expo-file-system', () => {
  class File {
    uri: string;
    constructor(dir: { uri: string }, name: string) {
      this.uri = `${dir.uri}/${name}`;
    }
    create(): void {
      // in memory: nothing to create
    }
    write() {
      return Promise.resolve();
    }
  }
  return { File, Paths: { cache: { uri: 'file:///cache' } } };
});
// Native Google sign-in (BJ-450): the native module is absent in Jest.
jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {
    configure: jest.fn(),
    hasPlayServices: jest.fn(async () => true),
    signIn: jest.fn(async () => ({ type: 'cancelled', data: null })),
    signOut: jest.fn(async () => null),
  },
  isErrorWithCode: (e: unknown) => typeof (e as { code?: unknown })?.code === 'string',
  statusCodes: { SIGN_IN_CANCELLED: 'SIGN_IN_CANCELLED', IN_PROGRESS: 'IN_PROGRESS' },
}));

jest.mock('expo-sharing', () => ({
  shareAsync: jest.fn(async () => undefined),
  isAvailableAsync: jest.fn(async () => true),
}));

// @sentry/react-native (BJ-321): native SDK replaced by spies.
jest.mock('@sentry/react-native', () => ({
  init: jest.fn(),
  close: jest.fn(async () => true),
}));

jest.mock('react-native-purchases', () => ({
  __esModule: true,
  default: {
    configure: jest.fn(),
    logIn: jest.fn(async () => ({ created: false })),
    getProducts: jest.fn(async () => []),
    purchaseStoreProduct: jest.fn(async () => ({})),
    restorePurchases: jest.fn(async () => ({ nonSubscriptionTransactions: [] })),
  },
  PRODUCT_CATEGORY: { NON_SUBSCRIPTION: 'NON_SUBSCRIPTION' },
  PURCHASES_ERROR_CODE: {
    PURCHASE_CANCELLED_ERROR: '1',
    STORE_PROBLEM_ERROR: '2',
    PURCHASE_NOT_ALLOWED_ERROR: '3',
    NETWORK_ERROR: '10',
    PAYMENT_PENDING_ERROR: '20',
    CONFIGURATION_ERROR: '23',
  },
}));
// Local notifications (BJ-240): a fake module; tests inspect and override these mocks.
jest.mock('expo-notifications', () => ({
  getPermissionsAsync: jest.fn(async () => ({ granted: false, canAskAgain: true })),
  requestPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
  cancelAllScheduledNotificationsAsync: jest.fn(async () => undefined),
  scheduleNotificationAsync: jest.fn(async () => 'id'),
  setNotificationChannelAsync: jest.fn(async () => null),
  getExpoPushTokenAsync: jest.fn(async () => ({
    type: 'expo',
    data: 'ExponentPushToken[abcdefghij0123456789]',
  })),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  getLastNotificationResponseAsync: jest.fn(async () => null),
  AndroidImportance: { DEFAULT: 3, HIGH: 4 },
  SchedulableTriggerInputTypes: { DATE: 'date' },
}));

afterEach(async () => {
  await mockAsyncStorage.clear();
});
// Camera (BJ-157): the QR scanner renders a plain View; tests call its onBarcodeScanned prop and
// override the permission answer per test.
jest.mock('expo-camera', () => {
  const { View } = jest.requireActual<typeof ReactNative>('react-native');
  const { createElement } = jest.requireActual<typeof React>('react');
  return {
    CameraView: (props: Record<string, unknown>) =>
      createElement(View, { testID: 'qr-camera', ...props }),
    Camera: {
      requestCameraPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
    },
  };
});
