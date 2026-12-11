import { act } from '@testing-library/react-native';

import { useSession } from './session';
import {
  ENTITLEMENT_POLL,
  ownsProduct,
  resetEntitlementsForTests,
  startEntitlementsSync,
  useEntitlements,
  waitForEntitlement,
} from './entitlements';
import { fakeSupabase, resetStores } from '../../test/utils';

afterEach(() => {
  resetEntitlementsForTests();
  resetStores();
});

const none = {
  pro: false,
  packs: [] as string[],
  allPacks: false,
  club: false,
  clubExpiresAt: null,
};

describe('ownsProduct', () => {
  it('maps store product ids to server entitlements', () => {
    expect(ownsProduct('pro', { ...none, pro: true })).toBe(true);
    expect(ownsProduct('pro', none)).toBe(false);
    expect(ownsProduct('all_packs', { ...none, allPacks: true })).toBe(true);
    expect(ownsProduct('pack_mat', { ...none, packs: ['mat'] })).toBe(true);
    expect(ownsProduct('pack_mat', { ...none, allPacks: true })).toBe(true);
    expect(ownsProduct('pack_mat', none)).toBe(false);
    // BJ-410: Club is its own entitlement, not a pack.
    expect(ownsProduct('club', { ...none, club: true })).toBe(true);
    expect(ownsProduct('club', { ...none, allPacks: true })).toBe(false);
  });
});

describe('waitForEntitlement', () => {
  it('polls get_entitlements until the webhook has granted the product', async () => {
    let calls = 0;
    fakeSupabase({ get_entitlements: () => ({ ...none, pro: ++calls >= 3 }) });
    const sleeps: number[] = [];
    const granted = await waitForEntitlement('pro', {
      sleep: async (ms) => void sleeps.push(ms),
    });
    expect(granted).toBe(true);
    expect(calls).toBe(3);
    expect(sleeps).toEqual([ENTITLEMENT_POLL.intervalMs, ENTITLEMENT_POLL.intervalMs]);
    expect(useEntitlements.getState().pro).toBe(true);
  });

  it('gives up after 30 s and reports not granted', async () => {
    let calls = 0;
    fakeSupabase({
      get_entitlements: () => {
        calls += 1;
        return none;
      },
    });
    let clock = 0;
    const granted = await waitForEntitlement('pro', {
      now: () => clock,
      sleep: async (ms) => {
        clock += ms;
      },
    });
    expect(ENTITLEMENT_POLL.timeoutMs).toBe(30_000);
    expect(granted).toBe(false);
    expect(calls).toBe(ENTITLEMENT_POLL.timeoutMs / ENTITLEMENT_POLL.intervalMs + 1);
  });

  it('keeps polling through failed refreshes', async () => {
    let calls = 0;
    fakeSupabase({
      get_entitlements: () => {
        calls += 1;
        if (calls === 1) throw new Error('offline');
        return { ...none, allPacks: true };
      },
    });
    expect(await waitForEntitlement('all_packs', { sleep: async () => undefined })).toBe(true);
  });

  it('uses real timers by default', async () => {
    fakeSupabase({ get_entitlements: () => ({ ...none, pro: true }) });
    expect(await waitForEntitlement('pro')).toBe(true);
  });
});

describe('refresh', () => {
  it('reads what a Pro owner has from a server without the Club migration (BJ-369)', async () => {
    fakeSupabase({ get_entitlements: () => ({ pro: true, packs: [], allPacks: false }) });
    await expect(useEntitlements.getState().refresh()).resolves.toMatchObject({ pro: true });
    expect(useEntitlements.getState()).toMatchObject({
      pro: true,
      club: false,
      clubExpiresAt: null,
      loaded: true,
    });
  });
});

describe('startEntitlementsSync', () => {
  it('reads get_entitlements whenever a player is signed in', async () => {
    let calls = 0;
    fakeSupabase({
      get_entitlements: () => {
        calls += 1;
        return { ...none, pro: true };
      },
    });
    useSession.setState({ userId: 'u1' });
    const stop = startEntitlementsSync();
    await act(async () => undefined);
    expect(calls).toBe(1);
    expect(useEntitlements.getState()).toMatchObject({ pro: true, loaded: true });

    useSession.setState({ userId: null });
    await act(async () => undefined);
    expect(useEntitlements.getState()).toMatchObject({ pro: false, loaded: false });

    useSession.setState({ userId: 'u2' });
    await act(async () => undefined);
    expect(calls).toBe(2);
    stop();
    useSession.setState({ userId: 'u3' });
    await act(async () => undefined);
    expect(calls).toBe(2);
  });
});
