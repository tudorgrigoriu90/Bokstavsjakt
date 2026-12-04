import letterReveal from '@bokstavsjakt/content/sounds/letter-reveal.wav';
import podium from '@bokstavsjakt/content/sounds/podium.wav';
import stop from '@bokstavsjakt/content/sounds/stop.wav';
import success from '@bokstavsjakt/content/sounds/success.wav';
import tick from '@bokstavsjakt/content/sounds/tick.wav';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';

import { useSettings } from '../stores/settings';

/**
 * Sound and haptic feedback for key moments (§9.2, BJ-333). Every call reads the Settings at
 * call time, so the Ljud / Vibration toggles take effect immediately.
 *
 * Sounds: the original CC0 effects from packages/content/sounds (`sounds.effects` in
 * docs/LICENSES.md, about 80 kB in total), played with expo-audio. `playsInSilentMode: false`
 * lets the system silent switch mute them, and `mixWithOthers` never stops the player's music.
 */
export type SoundId = 'letterReveal' | 'stop' | 'podium' | 'tick' | 'success';

/** Bundled sound assets by id (Metro asset ids). */
export const SOUND_FILES: Partial<Record<SoundId, number>> = {
  letterReveal,
  stop,
  podium,
  tick,
  success,
};

export type SoundPlayer = (asset: number, id: SoundId) => Promise<void>;

let players = new Map<SoundId, AudioPlayer>();
let audioMode: Promise<void> | null = null;

/** expo-audio backend: one cached player per sound, rewound before each play. */
const expoAudioPlayer: SoundPlayer = async (asset, id) => {
  audioMode ??= setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' });
  await audioMode;
  let p = players.get(id);
  if (!p) {
    p = createAudioPlayer(asset);
    players.set(id, p);
  } else {
    await p.seekTo(0);
  }
  p.play();
};

let player: SoundPlayer = expoAudioPlayer;

/** Replaces the audio backend (a fake in tests); null restores expo-audio. */
export function setSoundPlayer(next: SoundPlayer | null): void {
  player = next ?? expoAudioPlayer;
}

export function resetSoundsForTests(): void {
  players = new Map();
  audioMode = null;
}

/** Plays a sound if sound is on and the asset exists; never throws. */
export async function playSound(id: SoundId): Promise<boolean> {
  if (!useSettings.getState().sound) return false;
  const asset = SOUND_FILES[id];
  if (asset === undefined) return false;
  try {
    await player(asset, id);
    return true;
  } catch {
    return false;
  }
}

export type HapticKind = 'tap' | 'impact' | 'success' | 'warning' | 'error';

/** A haptic pulse if Vibration is on; never throws (unsupported devices just stay silent). */
export async function haptic(kind: HapticKind): Promise<boolean> {
  if (!useSettings.getState().haptics) return false;
  try {
    switch (kind) {
      case 'tap':
        await Haptics.selectionAsync();
        break;
      case 'impact':
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        break;
      case 'success':
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        break;
      case 'warning':
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        break;
      case 'error':
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        break;
    }
    return true;
  } catch {
    return false;
  }
}
