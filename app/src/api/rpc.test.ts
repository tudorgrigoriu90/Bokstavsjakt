import { z } from 'zod';

import { fakeSupabase, resetStores, rpcFailure, testProfile } from '../../test/utils';
import { ApiError, isNetworkMessage, toApiError } from './errors';
import { ensureProfile, updateProfile } from './profile';
import { callRpc } from './rpc';
import { setSupabaseForTests } from './supabase';

afterEach(() => {
  resetStores();
  setSupabaseForTests(undefined);
});

const schemas = {
  payload: z.strictObject({ a: z.number() }),
  result: z.strictObject({ ok: z.literal(true) }),
};

describe('callRpc', () => {
  it('sends { p } and returns the validated result', async () => {
    const fake = fakeSupabase({ do_it: () => ({ ok: true }) });
    await expect(callRpc('do_it', { a: 1 }, schemas)).resolves.toEqual({ ok: true });
    expect(fake.rpc).toHaveBeenCalledWith('do_it', { p: { a: 1 } });
  });

  it('rejects an invalid payload before sending', async () => {
    const fake = fakeSupabase();
    await expect(callRpc('do_it', { a: 1, extra: 2 } as never, schemas)).rejects.toMatchObject({
      code: 'invalid_payload',
    });
    expect(fake.rpc).not.toHaveBeenCalled();
  });

  it('maps server error codes', async () => {
    fakeSupabase({
      do_it: () => {
        throw rpcFailure('room_full', '{"max":10}');
      },
    });
    const err = await callRpc('do_it', { a: 1 }, schemas).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ code: 'room_full', detail: '{"max":10}' });
  });

  it('rejects a response that breaks the schema', async () => {
    fakeSupabase({ do_it: () => ({ ok: true, secret: 1 }) });
    await expect(callRpc('do_it', { a: 1 }, schemas)).rejects.toMatchObject({
      code: 'invalid_response',
    });
  });

  it('maps thrown network failures', async () => {
    const fake = fakeSupabase();
    fake.rpc.mockRejectedValueOnce(new TypeError('Network request failed'));
    await expect(callRpc('do_it', { a: 1 }, schemas)).rejects.toMatchObject({ code: 'network' });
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
