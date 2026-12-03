import type { RpcResponse } from '@bokstavsjakt/protocol';
import { create } from 'zustand';

import { callRpc } from '../api/rpc';

export type Entitlements = RpcResponse<'get_entitlements'>;

export const NO_ENTITLEMENTS: Entitlements = { pro: false, packs: [], allPacks: false };

/**
 * What the server says the player owns (FR-121, FR-123). The UI only reflects this; the server
 * enforces every limit itself, so a forged flag here unlocks nothing (`pro_required`).
 * Not persisted: it is re-read from `get_entitlements` on start and after purchases.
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

export function resetEntitlementsForTests(): void {
  useEntitlements.setState({ ...NO_ENTITLEMENTS, loaded: false });
}
