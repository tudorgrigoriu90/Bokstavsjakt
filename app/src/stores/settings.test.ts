import AsyncStorage from '@react-native-async-storage/async-storage';

import { act } from '@testing-library/react-native';

import {
  defaultGameLanguage,
  DEFAULT_SETTINGS,
  pickSettings,
  SELECTABLE_LANGUAGES,
  SETTINGS_STORAGE_KEY,
  useSettings,
} from './settings';

describe('settings store', () => {
  it('defaults to Swedish and the system theme', () => {
    const s = useSettings.getState();
    expect(s.language).toBe('sv');
    expect(s.theme).toBe('system');
  });

  it('updates and persists only the data fields', async () => {
    useSettings.getState().setTheme('dark');
    useSettings.getState().setLanguage('sv');
    expect(useSettings.getState()).toMatchObject({ theme: 'dark', language: 'sv' });
    const raw = await AsyncStorage.getItem(SETTINGS_STORAGE_KEY);
    expect(JSON.parse(raw ?? '{}').state).toEqual({
      ...DEFAULT_SETTINGS,
      theme: 'dark',
      language: 'sv',
    });
  });

  it('has privacy-safe defaults: analytics off until the player opts in, reminders on (BJ-489)', () => {
    const s = useSettings.getState();
    expect(s.reminderEnabled).toBe(true);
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

  it('offers Svenska and Română (BJ-351)', () => {
    expect(SELECTABLE_LANGUAGES.slice(0, 2)).toEqual(['sv', 'ro']);
    useSettings.getState().setLanguage('ro');
    expect(useSettings.getState().language).toBe('ro');
    useSettings.getState().update({ language: 'sv' });
    expect(useSettings.getState().language).toBe('sv');
    useSettings.setState(DEFAULT_SETTINGS);
  });

  it('keeps English hidden (OQ-61)', () => {
    useSettings.getState().setLanguage('en');
    expect(useSettings.getState().language).toBe('sv');
    // A server copy (profiles.settings) or an old device may still say English.
    useSettings.getState().update({ language: 'en', sound: false });
    expect(useSettings.getState()).toMatchObject({ language: 'sv', sound: false });
    useSettings.setState(DEFAULT_SETTINGS);
  });

  it('turns a stored English choice back into Swedish when the app starts', async () => {
    await AsyncStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({ state: { ...DEFAULT_SETTINGS, language: 'en', sound: false }, version: 0 }),
    );
    await useSettings.persist.rehydrate();
    expect(useSettings.getState()).toMatchObject({ language: 'sv', sound: false });
    useSettings.setState(DEFAULT_SETTINGS);
  });

  it('has a game country that defaults from the UI language (BJ-358)', async () => {
    expect(DEFAULT_SETTINGS.gameLanguage).toBe('sv');
    expect(defaultGameLanguage('ro')).toBe('ro');
    expect(defaultGameLanguage('sv')).toBe('sv');
    expect(defaultGameLanguage('en')).toBe('sv');
    // A stored state from before BJ-358 gets the country of its UI language.
    await AsyncStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({ state: { language: 'ro' }, version: 0 }),
    );
    await useSettings.persist.rehydrate();
    expect(useSettings.getState().gameLanguage).toBe('ro');
    act(() => useSettings.getState().setGameLanguage('sv'));
    expect(useSettings.getState().gameLanguage).toBe('sv');
  });

  it('turns every notification on for an install from before BJ-489, once', async () => {
    expect(DEFAULT_SETTINGS).toMatchObject({
      reminderEnabled: true,
      friendReminder: true,
      invitePush: true,
      notificationsAsked: false,
    });
    await AsyncStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({
        state: { language: 'ro', reminderEnabled: false, friendReminder: false, invitePush: false },
        version: 0,
      }),
    );
    await useSettings.persist.rehydrate();
    expect(useSettings.getState()).toMatchObject({
      reminderEnabled: true,
      friendReminder: true,
      invitePush: true,
    });
    // Once asked, the player's own choice stays.
    await AsyncStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({
        state: { reminderEnabled: false, friendReminder: true, notificationsAsked: true },
        version: 0,
      }),
    );
    await useSettings.persist.rehydrate();
    expect(useSettings.getState()).toMatchObject({ reminderEnabled: false, friendReminder: true });
    useSettings.setState(DEFAULT_SETTINGS);
  });
});
