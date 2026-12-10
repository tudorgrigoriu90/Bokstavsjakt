import AsyncStorage from '@react-native-async-storage/async-storage';
import type { StoreApi } from 'zustand';

import { deleteMyData } from '../api/privacy';
import { getSupabase } from '../api/supabase';
import { useAnalyticsId } from '../stores/analyticsId';
import { useAnswers } from '../stores/answers';
import { useDailyDraft } from '../stores/dailyDraft';
import { useDailyStatus } from '../stores/dailyStatus';
import { useGameHistory } from '../stores/gameHistory';
import { useOnboarding } from '../stores/onboarding';
import { usePendingInvite } from '../stores/pendingInvite';
import { useRecentRooms } from '../stores/recentRooms';
import { useRoom } from '../stores/room';
import { useRoomDraft } from '../stores/roomDraft';
import { resetSession, useSession } from '../stores/session';
import { useSettings } from '../stores/settings';
import { useSolo } from '../stores/solo';
import { useStatsCache } from '../stores/statsCache';

/** Back to the state the store had at first launch (actions included). */
function resettable<T>(store: StoreApi<T>): () => void {
  return () => store.setState(store.getInitialState(), true);
}

/**
 * Stores that belong to the signed-in player rather than the device. Cleared when the phone
 * switches to another player (Google sign-in, BJ-137). Entitlements reset themselves when the
 * session's user id changes (BJ-262); connectivity and toasts hold nothing personal.
 */
const ACCOUNT_STORES: readonly (() => void)[] = [
  resettable(useAnalyticsId),
  resettable(useAnswers),
  resettable(useDailyDraft),
  resettable(useDailyStatus),
  resettable(useStatsCache),
  resettable(useGameHistory),
  resettable(useRoom),
  resettable(useRoomDraft),
  resettable(usePendingInvite),
  resettable(useRecentRooms),
];

/** Every store that can hold something about the player. A new store with player data must be
 * added here (or to ACCOUNT_STORES). */
const PLAYER_STORES: readonly (() => void)[] = [
  resettable(useSettings),
  resettable(useOnboarding),
  resettable(useSolo),
  ...ACCOUNT_STORES,
];

export function resetAccountStores(): void {
  for (const reset of ACCOUNT_STORES) reset();
}

/**
 * Clears the device (BJ-251 AC4): every store back to its first-launch state, the Supabase
 * session dropped locally and AsyncStorage emptied. Resetting settings also turns reminders and
 * analytics off through their store subscriptions.
 */
export async function wipeLocalData(): Promise<void> {
  for (const reset of PLAYER_STORES) reset();
  // Idle first, so the auth watcher (BJ-398) does not sign straight in again on SIGNED_OUT.
  resetSession();
  try {
    // The auth user is already gone on the server; this only forgets the token on the phone.
    await getSupabase().auth.signOut({ scope: 'local' });
  } catch {
    // AsyncStorage.clear() below removes the token anyway.
  }
  await AsyncStorage.clear();
}

/**
 * "Radera allt" (FR-111): the server deletes everything first; only then is the device wiped and
 * a fresh anonymous session started, so the app is back at first launch. If the server call
 * fails (offline included) it throws and nothing is deleted anywhere.
 */
export async function deleteMyDataEverywhere(): Promise<void> {
  await deleteMyData();
  await wipeLocalData();
  await useSession.getState().bootstrap();
}
