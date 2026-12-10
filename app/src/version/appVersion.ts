import { create } from 'zustand';

import { getAppConfig } from '../api/appConfig';
import { onRpcError } from '../api/rpc';
import { getAppInfo } from '../config/appInfo';
import { useSession } from '../stores/session';

/**
 * Minimum supported version (NFR-REL-6, BJ-304). `updateRequired` blocks the whole app with the
 * "Dags att uppdatera" screen; `updateRecommended` shows the dismissible Home banner. Only a
 * reflection of the server: `get_app_config` and any RPC's `update_required` set it.
 */
export interface AppVersionState {
  updateRequired: boolean;
  updateRecommended: boolean;
  /** Feature flags from `app_config`. */
  flags: Record<string, boolean>;
  /** The banner was closed in this run of the app. */
  dismissed: boolean;
  dismiss: () => void;
}

const INITIAL = { updateRequired: false, updateRecommended: false, flags: {}, dismissed: false };

export const useAppVersion = create<AppVersionState>()((set) => ({
  ...INITIAL,
  dismiss: () => set({ dismissed: true }),
}));

onRpcError((code) => {
  if (code === 'update_required') useAppVersion.setState({ updateRequired: true });
});

/**
 * Asks the server about this version. Fails open: when the check cannot run, nothing is blocked
 * here, and the server still refuses old clients with `update_required`.
 */
export async function checkAppVersion(version: string = getAppInfo().version): Promise<void> {
  try {
    const config = await getAppConfig(version);
    useAppVersion.setState({
      updateRequired: config.updateRequired,
      updateRecommended: config.updateRecommended,
      flags: config.flags,
    });
  } catch {
    // Fail open (see above).
  }
}

/** Root-layout effect: checks whenever a session becomes ready. Returns a stop function. */
export function startAppVersionCheck(): () => void {
  let wasReady = useSession.getState().status === 'ready';
  if (wasReady) void checkAppVersion();
  return useSession.subscribe((s) => {
    const ready = s.status === 'ready';
    if (ready && !wasReady) void checkAppVersion();
    wasReady = ready;
  });
}

/**
 * Feature flags from `app_config.flags` (§14.11, BJ-331) with their defaults until the server has
 * answered. The server enforces the same flags; the client only hides what is switched off.
 */
export const FLAG_DEFAULTS = {
  publicRooms: false,
  // Off at launch until the owner decides (BJ-371, OQ-86); the server has the same default.
  freeTextChat: false,
  // School packs hidden at launch (BJ-371, OQ-86).
  schoolPacks: false,
  seasonalOverride: false,
  // Off until the Google provider is set up in Supabase Auth (BJ-137, OQ-73).
  googleLinking: false,
  // Off until Club can be bought (BJ-301): hides the locked monthly drops in the picker.
  club: false,
} as const;

export type FeatureFlag = keyof typeof FLAG_DEFAULTS;

export function useFeatureFlag(flag: FeatureFlag): boolean {
  return useAppVersion((s) => s.flags[flag] ?? FLAG_DEFAULTS[flag]);
}

/** Test hook. */
export function resetAppVersionForTests(): void {
  useAppVersion.setState(INITIAL);
}
