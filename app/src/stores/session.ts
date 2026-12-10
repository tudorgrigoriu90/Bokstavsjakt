import { create } from 'zustand';

import { ApiError, toApiError, type ApiErrorCode } from '../api/errors';
import { ensureProfile, type Profile } from '../api/profile';
import { getSupabase } from '../api/supabase';
import { backoffDelay } from '../lib/backoff';

export type SessionStatus = 'idle' | 'loading' | 'offline' | 'ready' | 'error';

export interface SessionState {
  status: SessionStatus;
  userId: string | null;
  profile: Profile | null;
  error: ApiErrorCode | null;
  /** Consecutive failed attempts (drives the backoff). */
  attempt: number;
  /** Signs in anonymously if needed and ensures the profile row (BJ-130). Safe to call twice. */
  bootstrap: () => Promise<void>;
  /** Cancels a scheduled retry and tries again now ("Försök igen"). */
  retryNow: () => Promise<void>;
  setProfile: (profile: Profile) => void;
}

let retryTimer: ReturnType<typeof setTimeout> | null = null;
let inFlight: Promise<void> | null = null;

function clearRetry() {
  if (retryTimer) clearTimeout(retryTimer);
  retryTimer = null;
}

async function signIn(): Promise<string> {
  const auth = getSupabase().auth;
  const { data: current, error: sessionError } = await auth.getSession();
  if (sessionError) throw toApiError(sessionError);
  if (current.session) return current.session.user.id;
  // FR-003: silent anonymous account. No e-mail, phone or other identifier (NFR-PRIV-1).
  const { data, error } = await auth.signInAnonymously();
  if (error) throw toApiError(error);
  const id = data.user?.id ?? data.session?.user.id;
  if (!id) throw new ApiError('not_authenticated');
  return id;
}

export const useSession = create<SessionState>()((set, get) => ({
  status: 'idle',
  userId: null,
  profile: null,
  error: null,
  attempt: 0,

  bootstrap: () => {
    if (inFlight) return inFlight;
    clearRetry();
    set({ status: 'loading', error: null });
    inFlight = (async () => {
      try {
        const userId = await signIn();
        const profile = await ensureProfile();
        set({ status: 'ready', userId, profile, attempt: 0, error: null });
      } catch (err) {
        const e = toApiError(err);
        const attempt = get().attempt;
        if (e.code === 'network') {
          // Offline at first launch: show the offline state and retry with backoff.
          set({ status: 'offline', error: e.code, attempt: attempt + 1 });
          retryTimer = setTimeout(
            () => void get().bootstrap(),
            backoffDelay(attempt, { maxMs: 30_000 }),
          );
        } else {
          set({ status: 'error', error: e.code, attempt: attempt + 1 });
        }
      } finally {
        inFlight = null;
      }
    })();
    return inFlight;
  },

  retryNow: () => {
    clearRetry();
    return get().bootstrap();
  },

  setProfile: (profile) => set({ profile }),
}));

/**
 * FR-005 / LEG-2: only players who confirmed they are 13 or older get free-text chat, public rooms,
 * analytics and crash reporting. Unknown (no profile yet) counts as not confirmed.
 */
export function isAgeConfirmed(state: Pick<SessionState, 'profile'>): boolean {
  return state.profile?.ageConfirmed === true;
}

/** Hook form of `isAgeConfirmed` for screens (chat mode picker, public rooms, consent). */
export function useAgeConfirmed(): boolean {
  return useSession(isAgeConfirmed);
}

/**
 * BJ-398: a session that dies while the app runs (token revoked, refresh failed: Supabase then
 * emits SIGNED_OUT) is replaced by a new sign-in and the profile is loaded again, instead of
 * every later call failing with not_authenticated. A deliberate reset (`resetSession`, used by
 * "Radera mina data" before it signs out) leaves the store idle, so it is not undone here.
 * Returns the unsubscribe function.
 */
export function watchAuth(): () => void {
  const { data } = getSupabase().auth.onAuthStateChange((event) => {
    if (event !== 'SIGNED_OUT') return;
    const { status } = useSession.getState();
    if (status === 'idle') return;
    resetSession();
    void useSession.getState().bootstrap();
  });
  return () => data.subscription.unsubscribe();
}

/** Forgets the signed-in player (after "Radera mina data"); the next bootstrap signs in anew. */
export function resetSession(): void {
  clearRetry();
  inFlight = null;
  useSession.setState({ status: 'idle', userId: null, profile: null, error: null, attempt: 0 });
}

/** Test hook. */
export function resetSessionForTests(): void {
  resetSession();
}
