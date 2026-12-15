import { useEffect, useState } from 'react';

import { useAnalyticsId } from './analyticsId';
import { useDailyStatus } from './dailyStatus';
import { useOnboarding } from './onboarding';
import { useProgress } from './progress';
import { useRecentRooms } from './recentRooms';
import { useSettings } from './settings';
import { useSolo } from './solo';

interface Persisted {
  persist: { hasHydrated: () => boolean; onFinishHydration: (fn: () => void) => () => void };
}

/** Every persisted store; add new ones here so the app waits for them on start. */
// Progress, solo, daily and recent rooms decide Home's first-time card (BJ-481).
const PERSISTED: Persisted[] = [
  useSettings,
  useOnboarding,
  useAnalyticsId,
  useProgress,
  useSolo,
  useDailyStatus,
  useRecentRooms,
];

function allHydrated(): boolean {
  return PERSISTED.every((s) => s.persist.hasHydrated());
}

/** True once all persisted stores have loaded from AsyncStorage. */
export function useStoresHydrated(): boolean {
  const [ready, setReady] = useState(allHydrated);
  useEffect(() => {
    if (ready) return;
    const update = () => setReady(allHydrated());
    const unsubs = PERSISTED.map((s) => s.persist.onFinishHydration(update));
    update();
    return () => unsubs.forEach((u) => u());
  }, [ready]);
  return ready;
}
