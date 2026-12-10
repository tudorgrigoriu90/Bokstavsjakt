import { fakeSupabase, resetStores, rpcFailure, testProfile } from '../../test/utils';
import { ApiError, isNetworkMessage, toApiError } from './errors';
import { ensureProfile, updateProfile } from './profile';
import { callRpc } from './rpc';
import { setSupabaseForTests } from './supabase';

afterEach(() => {
  resetStores();
  setSupabaseForTests(undefined);
});

const ROOM = '11111111-1111-4111-8111-111111111111';

describe('callRpc', () => {
  it('sends { p } and returns the protocol-validated result', async () => {
    const fake = fakeSupabase({ leave_room: () => ({ ok: true }) });
    await expect(callRpc('leave_room', { roomId: ROOM })).resolves.toEqual({ ok: true });
    expect(fake.rpc).toHaveBeenCalledWith('leave_room', { p: { roomId: ROOM } });
  });

  it('rejects an invalid payload before sending', async () => {
    const fake = fakeSupabase();
    await expect(callRpc('leave_room', { roomId: ROOM, extra: 2 } as never)).rejects.toMatchObject({
      code: 'invalid_payload',
    });
    await expect(callRpc('leave_room', { roomId: 'nope' })).rejects.toMatchObject({
      code: 'invalid_payload',
    });
    expect(fake.rpc).not.toHaveBeenCalled();
  });

  it('maps server error codes', async () => {
    fakeSupabase({
      leave_room: () => {
        throw rpcFailure('room_full', '{"max":10}');
      },
    });
    const err = await callRpc('leave_room', { roomId: ROOM }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ code: 'room_full', detail: '{"max":10}' });
  });

  it('drops keys a newer server adds (BJ-379) but rejects a broken answer', async () => {
    fakeSupabase({ leave_room: () => ({ ok: true, secret: 1 }) });
    await expect(callRpc('leave_room', { roomId: ROOM })).resolves.toEqual({ ok: true });
    fakeSupabase({ leave_room: () => ({ ok: 'yes' }) });
    await expect(callRpc('leave_room', { roomId: ROOM })).rejects.toMatchObject({
      code: 'invalid_response',
    });
  });

  it('accepts get_entitlements from a server without the Club migration (BJ-369)', async () => {
    // Protocol 8 answer: the web client is deployed before migrations are applied by hand.
    fakeSupabase({
      get_entitlements: () => ({ pro: true, packs: ['film_och_tv'], allPacks: false }),
    });
    await expect(callRpc('get_entitlements', {})).resolves.toEqual({
      pro: true,
      packs: ['film_och_tv'],
      allPacks: false,
      club: false,
      clubExpiresAt: null,
    });
  });

  it('tolerates an unknown key in an older-server answer too (BJ-379)', async () => {
    fakeSupabase({
      get_entitlements: () => ({ pro: true, packs: [], allPacks: false, secret: 1 }),
    });
    await expect(callRpc('get_entitlements', {})).resolves.toMatchObject({
      pro: true,
      club: false,
    });
  });

  it('keeps the Club fields a current server sends', async () => {
    const current = {
      pro: false,
      packs: [],
      allPacks: false,
      club: true,
      clubExpiresAt: '2027-01-01T10:00:00.000Z',
    };
    fakeSupabase({ get_entitlements: () => current });
    await expect(callRpc('get_entitlements', {})).resolves.toEqual(current);
  });

  it.each([
    ['a missing old field', { pro: true, allPacks: false }],
    ['no object', null],
    ['a list', [{ pro: true, packs: [], allPacks: false }]],
  ])('still rejects a get_entitlements answer with %s', async (_what, answer) => {
    fakeSupabase({ get_entitlements: () => answer });
    await expect(callRpc('get_entitlements', {})).rejects.toMatchObject({
      code: 'invalid_response',
    });
  });

  it('maps thrown network failures', async () => {
    const fake = fakeSupabase();
    fake.rpc.mockRejectedValueOnce(new TypeError('Network request failed'));
    await expect(callRpc('leave_room', { roomId: ROOM })).rejects.toMatchObject({
      code: 'network',
    });
  });

  it('reports an RPC the fake does not handle as unknown', async () => {
    fakeSupabase();
    await expect(callRpc('leave_room', { roomId: ROOM })).rejects.toMatchObject({
      code: 'unknown',
    });
  });
});

describe('toApiError', () => {
  it('handles every input kind', () => {
    const e = new ApiError('banned');
    expect(toApiError(e)).toBe(e);
    expect(toApiError({ message: 'wrong_password' }).code).toBe('wrong_password');
    expect(toApiError({ message: 'Failed to fetch' }).code).toBe('network');
    expect(toApiError({ message: 'boom', details: '' }).code).toBe('unknown');
    expect(toApiError('weird').code).toBe('unknown');
    expect(toApiError(null).code).toBe('unknown');
    expect(new ApiError('unknown').message).toBe('unknown');
    expect(isNetworkMessage('request timeout')).toBe(true);
  });
});

describe('profile RPCs', () => {
  it('ensure_profile returns the profile', async () => {
    fakeSupabase({ ensure_profile: () => testProfile() });
    await expect(ensureProfile()).resolves.toEqual(testProfile());
  });

  it('update_profile sends only known fields', async () => {
    const fake = fakeSupabase({ update_profile: (p) => testProfile(p as object) });
    await expect(updateProfile({ nickname: 'Åsa' })).resolves.toMatchObject({ nickname: 'Åsa' });
    expect(fake.rpc).toHaveBeenCalledWith('update_profile', { p: { nickname: 'Åsa' } });
  });
});
