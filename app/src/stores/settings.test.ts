import AsyncStorage from '@react-native-async-storage/async-storage';

import { DEFAULT_SETTINGS, pickSettings, SETTINGS_STORAGE_KEY, useSettings } from './settings';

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
    expect(JSON.parse(raw ?? '{}').state).toEqual({
      ...DEFAULT_SETTINGS,
      theme: 'dark',
      language: 'en',
    });
  });

  it('has privacy-safe defaults: reminders and analytics off until the player opts in', () => {
    const s = useSettings.getState();
    expect(s.reminderEnabled).toBe(false);
    expect(s.reminderTime).toBe('18:00');
    expect(s.analyticsConsent).toBeNull();
    expect(s.reduceMotion).toBeNull();
    expect(s.chatDefault).toBe('phrases');
  });

  it('update merges a patch and pickSettings drops the setters', () => {
    useSettings.getState().update({ sound: false, reminderTime: '07:30' });
    const picked = pickSettings(useSettings.getState());
    expect(picked).toMatchObject({ sound: false, reminderTime: '07:30' });
    expect(Object.keys(picked).sort()).toEqual(Object.keys(DEFAULT_SETTINGS).sort());
    useSettings.setState(DEFAULT_SETTINGS);
  });
});
