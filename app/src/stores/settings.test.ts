import AsyncStorage from '@react-native-async-storage/async-storage';

import { SETTINGS_STORAGE_KEY, useSettings } from './settings';

describe('settings store', () => {
  it('defaults to Swedish and the system theme', () => {
    const s = useSettings.getState();
    expect(s.language).toBe('sv');
    expect(s.theme).toBe('system');
  });

  it('updates and persists only the data fields', async () => {
    useSettings.getState().setTheme('dark');
    useSettings.getState().setLanguage('en');
    expect(useSettings.getState()).toMatchObject({ theme: 'dark', language: 'en' });
    const raw = await AsyncStorage.getItem(SETTINGS_STORAGE_KEY);
    expect(JSON.parse(raw ?? '{}').state).toEqual({ theme: 'dark', language: 'en' });
  });
});
