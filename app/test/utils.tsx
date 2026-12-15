/**
 * Shared test helpers for app tests (import with a relative path, e.g. '../../test/utils').
 *
 * - `fakeSupabase({ ensure_profile: () => profile })` installs a fake client: each RPC handler gets
 *   the payload `p` and returns the data, or throws `rpcFailure('room_full')` to make the RPC fail
 *   like Postgres `raise exception 'room_full'` does.
 * - `resetStores()` puts every zustand store back to its initial state (call in afterEach).
 */
import type { SupabaseClient } from '@supabase/supabase-js';

import type { Profile } from '../src/api/profile';
import { setSupabaseForTests } from '../src/api/supabase';
import { useCountryNotice } from '../src/screens/country/country';
import { useAnalyticsId } from '../src/stores/analyticsId';
import { useConnectivity } from '../src/stores/connectivity';
import { ONBOARDING_STEPS, useOnboarding } from '../src/stores/onboarding';
import { usePendingInvite } from '../src/stores/pendingInvite';
import { PROGRESS_DEFAULTS, useProgress } from '../src/stores/progress';
import { SOLO_DEFAULTS, useSolo } from '../src/stores/solo';
import { resetSessionForTests } from '../src/stores/session';
import { DEFAULT_SETTINGS, useSettings, type ThemePreference } from '../src/stores/settings';
import { resetAppVersionForTests } from '../src/version/appVersion';

export function setTheme(theme: ThemePreference): void {
  useSettings.setState({ theme });
}

export function resetStores(): void {
  useSettings.setState(DEFAULT_SETTINGS);
  useOnboarding.setState({ done: {} });
  useAnalyticsId.setState({ id: null });
  useConnectivity.setState({ online: true });
  usePendingInvite.setState({ code: null });
  useProgress.setState(PROGRESS_DEFAULTS);
  useSolo.setState(SOLO_DEFAULTS);
  useCountryNotice.setState({ shown: null, id: 0 });
  resetSessionForTests();
  resetAppVersionForTests();
}

/** Marks every first-launch step as done, so routes render the home screen. */
export function completeOnboarding(): void {
  useOnboarding.setState({
    done: Object.fromEntries(ONBOARDING_STEPS.map((s) => [s, true])),
  });
}

/** A failure the fake RPC returns as `{ error: { message: code } }`. */
export class RpcFailure {
  constructor(
    readonly message: string,
    readonly details: string | null = null,
  ) {}
}

export function rpcFailure(code: string, details: string | null = null): RpcFailure {
  return new RpcFailure(code, details);
}

type Handler = (p: unknown) => unknown;

export interface FakeSupabase {
  client: SupabaseClient;
  rpc: jest.Mock;
  auth: {
    getSession: jest.Mock;
    signInAnonymously: jest.Mock;
    signOut: jest.Mock;
    linkIdentity: jest.Mock;
    signInWithOAuth: jest.Mock;
    exchangeCodeForSession: jest.Mock;
    signInWithIdToken: jest.Mock;
    onAuthStateChange: jest.Mock;
  };
  /** Emits an auth event to the `onAuthStateChange` listeners (BJ-398). */
  emitAuth: (event: string, session?: { user: { id: string } } | null) => void;
}

export const TEST_USER_ID = '00000000-0000-4000-8000-000000000001';

export function testProfile(overrides: Partial<Profile> = {}): Profile {
  return {
    userId: TEST_USER_ID,
    nickname: null,
    avatar: null,
    ageConfirmed: false,
    showProBadge: true,
    settings: {},
    createdAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

/** Installs a fake Supabase client. Unhandled RPCs fail with `unknown`. */
export function fakeSupabase(
  handlers: Record<string, Handler> = {},
  opts: { session?: boolean } = {},
): FakeSupabase {
  const rpc = jest.fn(async (name: string, args: { p: unknown }) => {
    const handler = handlers[name];
    if (!handler) return { data: null, error: { message: `no fake for ${name}` } };
    try {
      return { data: await handler(args.p), error: null };
    } catch (e) {
      if (e instanceof RpcFailure) return { data: null, error: e };
      throw e;
    }
  });
  const user = { id: TEST_USER_ID };
  const listeners = new Set<(event: string, session: unknown) => void>();
  const auth = {
    onAuthStateChange: jest.fn((fn: (event: string, session: unknown) => void) => {
      listeners.add(fn);
      return { data: { subscription: { unsubscribe: () => listeners.delete(fn) } } };
    }),
    getSession: jest.fn(async () => ({
      data: { session: opts.session ? { user } : null },
      error: null,
    })),
    signInAnonymously: jest.fn(async () => ({ data: { user, session: { user } }, error: null })),
    signOut: jest.fn(async () => ({ error: null })),
    linkIdentity: jest.fn(async () => ({
      data: { provider: 'google', url: 'https://auth.example/link' },
      error: null,
    })),
    signInWithOAuth: jest.fn(async () => ({
      data: { provider: 'google', url: 'https://auth.example/signin' },
      error: null,
    })),
    exchangeCodeForSession: jest.fn(async () => ({
      data: { session: { user }, user },
      error: null,
    })),
    signInWithIdToken: jest.fn(async () => ({
      data: { session: { user }, user },
      error: null,
    })),
  };
  const client = { rpc, auth } as unknown as SupabaseClient;
  setSupabaseForTests(client);
  const emitAuth = (event: string, session: { user: { id: string } } | null = null) => {
    for (const fn of [...listeners]) fn(event, session);
  };
  return { client, rpc, auth, emitAuth };
}
