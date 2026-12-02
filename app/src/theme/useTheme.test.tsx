import { renderHook } from '@testing-library/react-native';
import * as RN from 'react-native';

import { resetStores, setTheme } from '../../test/utils';
import { resolveThemeName, useTheme } from './useTheme';

afterEach(() => {
  jest.restoreAllMocks();
  resetStores();
});

describe('resolveThemeName', () => {
  it('follows an explicit choice, else the system scheme', () => {
    expect(resolveThemeName('light', 'dark')).toBe('light');
    expect(resolveThemeName('dark', 'light')).toBe('dark');
    expect(resolveThemeName('system', 'dark')).toBe('dark');
    expect(resolveThemeName('system', 'light')).toBe('light');
    expect(resolveThemeName('system', null)).toBe('light');
  });
});

describe('useTheme', () => {
  it('uses the system dark scheme by default', async () => {
    jest.spyOn(RN, 'useColorScheme').mockReturnValue('dark');
    const { result } = await renderHook(() => useTheme());
    expect(result.current.name).toBe('dark');
  });

  it('honours the Settings override', async () => {
    jest.spyOn(RN, 'useColorScheme').mockReturnValue('dark');
    setTheme('light');
    const { result } = await renderHook(() => useTheme());
    expect(result.current.name).toBe('light');
  });
});
