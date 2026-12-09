import { act } from '@testing-library/react-native';

import { fakeSupabase, resetStores, testProfile } from '../../test/utils';
import { useSession } from './session';
import { DEFAULT_SETTINGS, useSettings } from './settings';
import { settingsFromServer, startSettingsSync, toServerSettings } from './settingsSync';

const SERVER_DEFAULTS = toServerSettings(DEFAULT_SETTINGS);

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.useRealTimers();
  resetStores();
});

function ready(settings: Record<string, unknown> = {}) {
  useSession.setState({ status: 'ready', profile: testProfile({ settings }) });
}

describe('settingsFromServer', () => {
  it('keeps valid fields and drops unknown or malformed ones', () => {
    expect(
      settingsFromServer({
        uiLanguage: 'en',
        sound: false,
        music: 'yes',
        reminderTime: '25:00',
        chatDefault: 'free',
        analyticsConsent: true,
        haptics: false,
        extra: 1,
      }),
    ).toEqual({
      language: 'en',
      sound: false,
      haptics: false,
      chatDefault: 'free',
      analyticsConsent: true,
    });
    expect(settingsFromServer({ reminderTime: '07:15', music: true })).toEqual({
      reminderTime: '07:15',
      music: true,
    });
    expect(settingsFromServer({ reminderTime: null })).toEqual({});
  });

  it('syncs the friends leaderboard opt-in (BJ-349)', () => {
    expect(settingsFromServer({ friendsLeaderboard: true })).toEqual({ friendsLeaderboard: true });
    expect(settingsFromServer({ friendsLeaderboard: 'yes' })).toEqual({});
    expect(
      toServerSettings({ ...DEFAULT_SETTINGS, friendsLeaderboard: true }).friendsLeaderboard,
    ).toBe(true);
  });

  it('syncs the game country (BJ-358, OQ-70)', () => {
    expect(settingsFromServer({ gameLanguage: 'ro' })).toEqual({ gameLanguage: 'ro' });
    expect(settingsFromServer({ gameLanguage: 'de' })).toEqual({});
    expect(toServerSettings({ ...DEFAULT_SETTINGS, gameLanguage: 'ro' }).gameLanguage).toBe('ro');
  });

  it('toServerSettings maps to the protocol shape', () => {
    expect(SERVER_DEFAULTS).toEqual({
      uiLanguage: 'sv',
      gameLanguage: 'sv',
      friendsLeaderboard: false,
      sound: true,
      music: false,
      haptics: true,
      chatDefault: 'phrases',
      reminderTime: null,
    });
    expect(
      toServerSettings({ ...DEFAULT_SETTINGS, reminderEnabled: true, analyticsConsent: false }),
    ).toMatchObject({ reminderTime: '18:00', analyticsConsent: false });
  });
});

describe('startSettingsSync', () => {
  it('uploads local settings when the server has none, then debounces later changes', async () => {
    const push = jest.fn().mockResolvedValue(undefined);
    const stop = startSettingsSync({ push, debounceMs: 100 });
    await act(() => ready());
    expect(push).toHaveBeenCalledWith(SERVER_DEFAULTS);
    push.mockClear();
    useSettings.getState().update({ sound: false });
    useSettings.getState().update({ music: true });
    expect(push).not.toHaveBeenCalled();
    jest.advanceTimersByTime(100);
    expect(push).toHaveBeenCalledTimes(1);
    expect(push).toHaveBeenCalledWith(expect.objectContaining({ sound: false, music: true }));
    stop();
    useSettings.getState().update({ haptics: false });
    jest.advanceTimersByTime(100);
    expect(push).toHaveBeenCalledTimes(1);
  });

  it('applies stored server settings without echoing them back', () => {
    ready({ uiLanguage: 'en', haptics: false });
    const push = jest.fn().mockResolvedValue(undefined);
    const stop = startSettingsSync({ push, debounceMs: 50 });
    // English is hidden (SELECTABLE_LANGUAGES), so a stored 'en' plays in Swedish.
    expect(useSettings.getState()).toMatchObject({ language: 'sv', haptics: false });
    jest.advanceTimersByTime(50);
    expect(push).not.toHaveBeenCalled();
    stop();
  });

  it('applies a stored Romanian UI language (BJ-351)', () => {
    ready({ uiLanguage: 'ro' });
    const stop = startSettingsSync({ push: jest.fn().mockResolvedValue(undefined) });
    expect(useSettings.getState().language).toBe('ro');
    stop();
    useSettings.setState({ language: 'sv' });
  });

  it('does not upload before the session is ready and swallows failures', async () => {
    const push = jest.fn().mockRejectedValue(new Error('offline'));
    const stop = startSettingsSync({ push, debounceMs: 10 });
    useSettings.getState().update({ sound: false });
    jest.advanceTimersByTime(10);
    expect(push).not.toHaveBeenCalled();
    useSettings.getState().update({ sound: true });
    useSession.setState({ status: 'ready' });
    stop();
    jest.advanceTimersByTime(10);
    expect(push).toHaveBeenCalledTimes(1);
  });

  it('uses update_profile by default', async () => {
    const fake = fakeSupabase({ update_profile: () => testProfile() });
    const stop = startSettingsSync();
    await act(() => ready());
    expect(fake.rpc).toHaveBeenCalledWith('update_profile', {
      p: { settings: SERVER_DEFAULTS },
    });
    stop();
  });
});
