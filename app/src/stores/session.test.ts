import { fakeSupabase, resetStores, rpcFailure, testProfile, TEST_USER_ID } from '../../test/utils';
import { backoffDelay } from '../lib/backoff';
import { useSession } from './session';

afterEach(() => {
  resetStores();
  jest.useRealTimers();
});

describe('session bootstrap (BJ-130)', () => {
  it('signs in anonymously on first launch and ensures the profile', async () => {
    const fake = fakeSupabase({ ensure_profile: () => testProfile() });
    await useSession.getState().bootstrap();
    expect(fake.auth.signInAnonymously).toHaveBeenCalledTimes(1);
    expect(fake.auth.signInAnonymously).toHaveBeenCalledWith();
    expect(useSession.getState()).toMatchObject({
      status: 'ready',
      userId: TEST_USER_ID,
      profile: testProfile(),
    });
  });

  it('reuses a persisted session', async () => {
    const fake = fakeSupabase({ ensure_profile: () => testProfile() }, { session: true });
    await useSession.getState().bootstrap();
    expect(fake.auth.signInAnonymously).not.toHaveBeenCalled();
    expect(useSession.getState().status).toBe('ready');
  });

  it('deduplicates concurrent calls', async () => {
    const fake = fakeSupabase({ ensure_profile: () => testProfile() });
    await Promise.all([useSession.getState().bootstrap(), useSession.getState().bootstrap()]);
    expect(fake.rpc).toHaveBeenCalledTimes(1);
  });

  it('goes offline and retries with backoff', async () => {
    jest.useFakeTimers();
    const fake = fakeSupabase({ ensure_profile: () => testProfile() });
    fake.auth.getSession.mockRejectedValueOnce(new TypeError('Network request failed'));
    fake.auth.getSession.mockRejectedValueOnce(new TypeError('Network request failed'));
    await useSession.getState().bootstrap();
    expect(useSession.getState()).toMatchObject({
      status: 'offline',
      error: 'network',
      attempt: 1,
    });
    await jest.advanceTimersByTimeAsync(backoffDelay(0));
    expect(useSession.getState()).toMatchObject({ status: 'offline', attempt: 2 });
    await jest.advanceTimersByTimeAsync(backoffDelay(1));
    expect(useSession.getState()).toMatchObject({ status: 'ready', attempt: 0 });
  });

  it('retryNow skips the wait', async () => {
    jest.useFakeTimers();
    const fake = fakeSupabase({ ensure_profile: () => testProfile() });
    fake.auth.getSession.mockRejectedValueOnce(new TypeError('Network request failed'));
    await useSession.getState().bootstrap();
    await useSession.getState().retryNow();
    expect(useSession.getState().status).toBe('ready');
  });

  it('reports non-network failures as errors', async () => {
    fakeSupabase({
      ensure_profile: () => {
        throw rpcFailure('banned');
      },
    });
    await useSession.getState().bootstrap();
    expect(useSession.getState()).toMatchObject({ status: 'error', error: 'banned' });
  });

  it('handles auth errors and a missing user', async () => {
    const fake = fakeSupabase({ ensure_profile: () => testProfile() });
    fake.auth.getSession.mockResolvedValueOnce({
      data: { session: null },
      error: { message: 'boom' },
    });
    await useSession.getState().bootstrap();
    expect(useSession.getState().error).toBe('unknown');

    fake.auth.signInAnonymously.mockResolvedValueOnce({
      data: { user: null, session: null },
      error: null,
    });
    await useSession.getState().bootstrap();
    expect(useSession.getState().error).toBe('not_authenticated');

    fake.auth.signInAnonymously.mockResolvedValueOnce({
      data: { user: null, session: null },
      error: { message: 'Anonymous sign-ins are disabled' },
    });
    await useSession.getState().bootstrap();
    expect(useSession.getState().error).toBe('unknown');

    fake.auth.signInAnonymously.mockResolvedValueOnce({
      data: { user: null, session: { user: { id: 'x' } } },
      error: null,
    });
    await useSession.getState().bootstrap();
    expect(useSession.getState().userId).toBe('x');
  });

  it('setProfile replaces the profile', () => {
    useSession.getState().setProfile(testProfile({ nickname: 'Åsa' }));
    expect(useSession.getState().profile?.nickname).toBe('Åsa');
  });
});

describe('backoffDelay', () => {
  it('doubles up to the cap and supports jitter', () => {
    expect(backoffDelay(0)).toBe(1000);
    expect(backoffDelay(3)).toBe(8000);
    expect(backoffDelay(10)).toBe(30_000);
    expect(backoffDelay(-1)).toBe(1000);
    expect(backoffDelay(1, { jitter: 0.5, random: () => 0 })).toBe(1000);
    expect(backoffDelay(1, { jitter: 0.5, random: () => 1 })).toBe(2000);
    expect(backoffDelay(1, { jitter: 0.5 })).toBeLessThanOrEqual(2000);
  });
});
