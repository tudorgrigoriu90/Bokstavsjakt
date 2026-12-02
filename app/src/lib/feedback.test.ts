import { LICENCE_ENTRIES } from '@bokstavsjakt/content';
import * as Haptics from 'expo-haptics';

import { resetStores } from '../../test/utils';
import { useSettings } from '../stores/settings';
import { haptic, playSound, setSoundPlayer, SOUND_FILES } from './feedback';

jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(async () => undefined),
  impactAsync: jest.fn(async () => undefined),
  notificationAsync: jest.fn(async () => undefined),
  ImpactFeedbackStyle: { Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

afterEach(() => {
  resetStores();
  setSoundPlayer(null);
  delete SOUND_FILES.stop;
  delete SOUND_FILES.podium;
  jest.clearAllMocks();
});

describe('haptic', () => {
  it('maps each kind to an expo-haptics call', async () => {
    await expect(haptic('tap')).resolves.toBe(true);
    await haptic('impact');
    await haptic('success');
    await haptic('warning');
    await haptic('error');
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
    expect(Haptics.impactAsync).toHaveBeenCalledWith('medium');
    expect(Haptics.notificationAsync).toHaveBeenCalledWith('success');
    expect(Haptics.notificationAsync).toHaveBeenCalledWith('warning');
    expect(Haptics.notificationAsync).toHaveBeenCalledWith('error');
  });

  it('is silent immediately after Vibration is turned off', async () => {
    useSettings.getState().update({ haptics: false });
    await expect(haptic('impact')).resolves.toBe(false);
    expect(Haptics.impactAsync).not.toHaveBeenCalled();
  });

  it('never throws on unsupported devices', async () => {
    jest.mocked(Haptics.selectionAsync).mockRejectedValueOnce(new Error('unsupported'));
    await expect(haptic('tap')).resolves.toBe(false);
  });
});

describe('playSound', () => {
  it('is a no-op while no sound files are bundled', async () => {
    const play = jest.fn(async () => undefined);
    setSoundPlayer(play);
    await expect(playSound('letterReveal')).resolves.toBe(false);
    expect(play).not.toHaveBeenCalled();
  });

  it('plays a registered sound and respects the Ljud toggle at call time', async () => {
    SOUND_FILES.stop = 42;
    const play = jest.fn(async () => undefined);
    await expect(playSound('stop')).resolves.toBe(false); // no player installed
    setSoundPlayer(play);
    await expect(playSound('stop')).resolves.toBe(true);
    expect(play).toHaveBeenCalledWith(42, 'stop');
    useSettings.getState().update({ sound: false });
    await expect(playSound('stop')).resolves.toBe(false);
    expect(play).toHaveBeenCalledTimes(1);
  });

  it('swallows player errors', async () => {
    SOUND_FILES.podium = 7;
    setSoundPlayer(async () => {
      throw new Error('decoder');
    });
    await expect(playSound('podium')).resolves.toBe(false);
  });

  it('only ships sounds that are licensed CC0 (LEG-5)', () => {
    const sounds = LICENCE_ENTRIES.filter((e) => e.kind === 'sound');
    for (const entry of sounds) expect(entry.licence).toBe('CC0-1.0');
    const shipped = sounds.some((e) => e.status === 'shipped');
    expect(Object.keys(SOUND_FILES).length > 0).toBe(shipped);
  });
});
