import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { LICENCE_ENTRIES } from '@bokstavsjakt/content';
import * as Audio from 'expo-audio';
import * as Haptics from 'expo-haptics';

import { resetStores } from '../../test/utils';
import { useSettings } from '../stores/settings';
import { haptic, playSound, resetSoundsForTests, setSoundPlayer, SOUND_FILES } from './feedback';

jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(async () => undefined),
  impactAsync: jest.fn(async () => undefined),
  notificationAsync: jest.fn(async () => undefined),
  ImpactFeedbackStyle: { Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

const BUNDLED = { ...SOUND_FILES };

afterEach(() => {
  resetStores();
  setSoundPlayer(null);
  resetSoundsForTests();
  Object.assign(SOUND_FILES, BUNDLED);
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
  it('bundles the five CC0 effects from packages/content/sounds', () => {
    expect(Object.keys(SOUND_FILES).sort()).toEqual(
      ['letterReveal', 'podium', 'stop', 'success', 'tick'].sort(),
    );
  });

  it('plays through expo-audio by default: one cached player per sound, rewound each time', async () => {
    await expect(playSound('letterReveal')).resolves.toBe(true);
    await expect(playSound('letterReveal')).resolves.toBe(true);
    expect(Audio.setAudioModeAsync).toHaveBeenCalledTimes(1);
    expect(Audio.setAudioModeAsync).toHaveBeenCalledWith({
      playsInSilentMode: false,
      interruptionMode: 'mixWithOthers',
    });
    expect(Audio.createAudioPlayer).toHaveBeenCalledTimes(1);
    expect(Audio.createAudioPlayer).toHaveBeenCalledWith(SOUND_FILES.letterReveal);
    const player = jest.mocked(Audio.createAudioPlayer).mock.results[0]?.value as {
      play: jest.Mock;
      seekTo: jest.Mock;
    };
    expect(player.seekTo).toHaveBeenCalledWith(0);
    expect(player.play).toHaveBeenCalledTimes(2);
  });

  it('plays a registered sound and respects the Ljud toggle at call time', async () => {
    const play = jest.fn(async () => undefined);
    setSoundPlayer(play);
    await expect(playSound('stop')).resolves.toBe(true);
    expect(play).toHaveBeenCalledWith(SOUND_FILES.stop, 'stop');
    useSettings.getState().update({ sound: false });
    await expect(playSound('stop')).resolves.toBe(false);
    expect(play).toHaveBeenCalledTimes(1);
  });

  it('skips unknown assets', async () => {
    delete SOUND_FILES.tick;
    const play = jest.fn(async () => undefined);
    setSoundPlayer(play);
    await expect(playSound('tick')).resolves.toBe(false);
    expect(play).not.toHaveBeenCalled();
  });

  it('swallows player errors', async () => {
    setSoundPlayer(async () => {
      throw new Error('decoder');
    });
    await expect(playSound('podium')).resolves.toBe(false);
  });

  it('keeps the bundled audio at or below 1 MB', () => {
    const dir = join(__dirname, '../../../packages/content/sounds');
    const total = readdirSync(dir).reduce((sum, f) => sum + statSync(join(dir, f)).size, 0);
    expect(total).toBeLessThanOrEqual(1024 * 1024);
  });

  it('only ships sounds that are licensed CC0 (LEG-5)', () => {
    const sounds = LICENCE_ENTRIES.filter((e) => e.kind === 'sound');
    for (const entry of sounds) expect(entry.licence).toBe('CC0-1.0');
    expect(sounds.some((e) => e.status === 'shipped')).toBe(true);
  });
});
