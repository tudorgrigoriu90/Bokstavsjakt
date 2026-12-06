import { Platform } from 'react-native';

import { useSession } from '../stores/session';
import { createFakePurchases } from './fake';
import { createRevenueCatPurchases } from './revenueCat';
import { PurchasesUnavailableError, type PurchasesService } from './types';

type Env = Record<string, string | undefined>;

/** Billing that is never reachable (release build without a store key). */
const unavailable: PurchasesService = {
  identify: () => Promise.resolve(),
  getProducts: () => Promise.reject(new PurchasesUnavailableError('no store key')),
  purchase: () => Promise.resolve({ status: 'unavailable' }),
  restore: () => Promise.reject(new PurchasesUnavailableError('no store key')),
};

/**
 * Picks the implementation: RevenueCat with the public SDK key for this platform; without a key
 * the in-memory fake in development and "unavailable" in release builds and always on web.
 */
export function selectPurchases(env: Env, os: string, dev: boolean): PurchasesService {
  // The browser game sells nothing (BJ-282): no SDK, no fake, whatever keys are set.
  if (os === 'web') return unavailable;
  const key =
    os === 'ios' ? env.EXPO_PUBLIC_REVENUECAT_IOS_KEY : env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY;
  if (key?.trim()) return createRevenueCatPurchases(key.trim());
  return dev ? createFakePurchases() : unavailable;
}

let service: PurchasesService | null = null;

export function getPurchases(): PurchasesService {
  service ??= selectPurchases(
    {
      EXPO_PUBLIC_REVENUECAT_ANDROID_KEY: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY,
      EXPO_PUBLIC_REVENUECAT_IOS_KEY: process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY,
    },
    Platform.OS,
    __DEV__,
  );
  return service;
}

/** Test hook: inject a fake (or null to re-select). */
export function setPurchasesForTests(next: PurchasesService | null): void {
  service = next;
}

/**
 * Logs the store SDK in as the Supabase user once the session is ready, so purchases reach the
 * webhook under the right uid (ADR-0003). Returns a stop function.
 */
export function startPurchasesIdentity(): () => void {
  let last: string | null = null;
  const run = (userId: string | null) => {
    if (!userId || userId === last) return;
    last = userId;
    getPurchases()
      .identify(userId)
      .catch(() => {
        last = null; // retried on the next session change
      });
  };
  run(useSession.getState().userId);
  return useSession.subscribe((s) => run(s.userId));
}
