import * as Haptics from 'expo-haptics';

import { useSettings } from '../stores/settings';

/**
 * Sound and haptic feedback for key moments (§9.2, BJ-333). Every call reads the Settings at
 * call time, so the Ljud / Vibration toggles take effect immediately.
 *
 * Sounds: the CC0 effects (letter reveal, STOPP, podium) are not delivered by CONTENT yet
 * (`sounds.kenney` is `planned` in docs/LICENSES.md), so the registry is empty and `playSound`
 * is a no-op (OQ in docs/OPEN-QUESTIONS.md). When the files land: add them to `SOUND_FILES`
 * (≤ 1 MB in total), install `expo-audio` with `npx expo install`, and play with
 * `playsInSilentMode: false` so the system silent switch mutes them.
 */
export type SoundId = 'letterReveal' | 'stop' | 'podium' | 'tick' | 'success';

/** Bundled sound assets by id (`require('…/x.ogg')`). Empty until CONTENT delivers CC0 files. */
export const SOUND_FILES: Partial<Record<SoundId, number>> = {};

export type SoundPlayer = (asset: number, id: SoundId) => Promise<void>;

let player: SoundPlayer | null = null;

/** Installs the audio backend (expo-audio once sounds exist; a fake in tests). */
export function setSoundPlayer(next: SoundPlayer | null): void {
  player = next;
}

/** Plays a sound if sound is on and the asset exists; never throws. */
export async function playSound(id: SoundId): Promise<boolean> {
  if (!useSettings.getState().sound) return false;
  const asset = SOUND_FILES[id];
  if (asset === undefined || !player) return false;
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
