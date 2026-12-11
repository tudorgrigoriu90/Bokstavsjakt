import { ALL_PACKS_PRODUCT_ID, ownsPack, PRO_PRODUCT_ID } from '@bokstavsjakt/content';
import type { RpcResponse } from '@bokstavsjakt/protocol';
import { create } from 'zustand';

import { callRpc } from '../api/rpc';
import { useSession } from './session';

export type Entitlements = RpcResponse<'get_entitlements'>;

export const NO_ENTITLEMENTS: Entitlements = {
  pro: false,
  packs: [],
  allPacks: false,
  club: false,
  clubExpiresAt: null,
};

/**
 * What the server says the player owns (FR-121, FR-123). The UI only reflects this; the server
 * enforces every limit itself, so a forged flag here unlocks nothing (`pro_required`).
 * Not persisted: it is re-read from `get_entitlements` on sign-in and after purchases.
 */
export interface EntitlementsState extends Entitlements {
  loaded: boolean;
  /** Re-reads `get_entitlements`; keeps the last known value on failure. */
  refresh: () => Promise<Entitlements | null>;
}

export const useEntitlements = create<EntitlementsState>()((set) => ({
  ...NO_ENTITLEMENTS,
  loaded: false,
  refresh: async () => {
    try {
      const e = await callRpc('get_entitlements', {});
      set({ ...e, loaded: true });
      return e;
    } catch {
      return null;
    }
  },
}));

/** Whether a store product id (`pro`, `all_packs`, `club`, `pack_<id>`) is granted in `e`. */
export function ownsProduct(productId: string, e: Entitlements): boolean {
  if (productId === PRO_PRODUCT_ID) return e.pro;
  if (productId === ALL_PACKS_PRODUCT_ID) return e.allPacks;
  if (productId === 'club') return e.club;
  return ownsPack(productId.replace(/^pack_/u, ''), e);
}

/** The webhook usually grants within seconds; after 30 s the store shows a "pending" note. */
export const ENTITLEMENT_POLL = { timeoutMs: 30_000, intervalMs: 2_000 };

export interface PollOptions {
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

const realSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * After a successful store purchase, polls `get_entitlements` until the server (RevenueCat
 * webhook, BJ-260) has granted `productId`, for at most {@link ENTITLEMENT_POLL.timeoutMs}.
 */
export async function waitForEntitlement(
  productId: string,
  { sleep = realSleep, now = Date.now }: PollOptions = {},
): Promise<boolean> {
  const deadline = now() + ENTITLEMENT_POLL.timeoutMs;
  for (;;) {
    const e = await useEntitlements.getState().refresh();
    if (e && ownsProduct(productId, e)) return true;
    if (now() >= deadline) return false;
    await sleep(ENTITLEMENT_POLL.intervalMs);
  }
}

/** Reads entitlements on every sign-in and forgets them on sign-out. Returns an unsubscribe. */
export function startEntitlementsSync(): () => void {
  const apply = (userId: string | null) => {
    if (userId) void useEntitlements.getState().refresh();
    else useEntitlements.setState({ ...NO_ENTITLEMENTS, loaded: false });
  };
  apply(useSession.getState().userId);
  return useSession.subscribe((s, prev) => {
    if (s.userId !== prev.userId) apply(s.userId);
  });
}

export function resetEntitlementsForTests(): void {
  useEntitlements.setState({ ...NO_ENTITLEMENTS, loaded: false });
}
