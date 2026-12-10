import AsyncStorage from '@react-native-async-storage/async-storage';

import { fakeSupabase, rpcFailure } from '../../test/utils';
import { ROOM_ID } from '../../test/room';
import { answersStorageKey, filledCount, useAnswers } from './answers';

const ROUND = 'c2d3e4f5-a6b7-4c8d-9e0f-1a2b3c4d5e6f';
const OTHER_ROUND = 'd3e4f5a6-b7c8-4d9e-8f0a-1b2c3d4e5f6a';
const KEY = answersStorageKey(ROOM_ID, ROUND);
const ACK = { accepted: true, receivedAt: '2026-12-01T18:01:31.000Z' };

const store = () => useAnswers.getState();
const saved = async () => JSON.parse((await AsyncStorage.getItem(KEY)) ?? 'null');

/** Simulates the app being killed: memory is gone, AsyncStorage stays. */
const kill = () => store().reset();

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.useRealTimers();
  store().reset();
});

describe('answers store (BJ-175)', () => {
  it('Gherkin "No lost answers": 5 answers survive an app kill and are submitted at round end', async () => {
    const fake = fakeSupabase({ submit_answers: () => ACK });
    await store().start(ROOM_ID, ROUND, 5);
    const typed = ['Örebro', 'Österrike', 'Älg', 'Ört', 'Ölglass'];
    typed.forEach((a, i) => store().setAnswer(i, a));
    const key = store().idempotencyKey;
    await jest.advanceTimersByTimeAsync(0);
    expect(await saved()).toEqual({ answers: typed, idempotencyKey: key });

    kill();
    expect(store().answers).toEqual([]);
    await store().start(ROOM_ID, ROUND, 5);
    expect(store().answers).toEqual(typed);
    expect(store().idempotencyKey).toBe(key);

    await expect(store().submit()).resolves.toBe('sent');
    expect(fake.rpc).toHaveBeenCalledTimes(1);
    expect(fake.rpc).toHaveBeenCalledWith('submit_answers', {
      p: { roomId: ROOM_ID, roundId: ROUND, answers: typed, idempotencyKey: key },
    });
    expect(await AsyncStorage.getItem(KEY)).toBeNull();
    expect(store().status).toBe('sent');
  });

  it('retries with backoff and the same key until acknowledged', async () => {
    let calls = 0;
    const keys: unknown[] = [];
    fakeSupabase({
      submit_answers: (p) => {
        keys.push((p as { idempotencyKey: string }).idempotencyKey);
        calls += 1;
        if (calls === 1) throw new TypeError('Network request failed');
        if (calls === 2) throw rpcFailure('rate_limited');
        return { ...ACK, accepted: false };
      },
    });
    await store().start(ROOM_ID, ROUND, 2);
    store().setAnswer(0, 'Ö');
    const done = store().submit();
    expect(store().submit()).toBe(done);
    await jest.advanceTimersByTimeAsync(0);
    expect(store().status).toBe('retrying');
    store().setAnswer(1, 'locked');
    expect(store().answers[1]).toBe('');
    await jest.advanceTimersByTimeAsync(500);
    expect(calls).toBe(2);
    await jest.advanceTimersByTimeAsync(1000);
    await expect(done).resolves.toBe('sent');
    expect(new Set(keys).size).toBe(1);
    await expect(store().submit()).resolves.toBe('sent');
    expect(calls).toBe(3);
  });

  it('stops at too_late and clears the draft', async () => {
    const fake = fakeSupabase({
      submit_answers: () => {
        throw rpcFailure('too_late');
      },
    });
    await store().start(ROOM_ID, ROUND, 1);
    store().setAnswer(0, 'Ö');
    await expect(store().submit()).resolves.toBe('too_late');
    await jest.advanceTimersByTimeAsync(60_000);
    expect(fake.rpc).toHaveBeenCalledTimes(1);
    expect(await AsyncStorage.getItem(KEY)).toBeNull();
    store().setAnswer(0, 'x');
    expect(store().answers[0]).toBe('Ö');
  });

  it('stops for good when the server refuses the player', async () => {
    fakeSupabase({
      submit_answers: () => {
        throw rpcFailure('not_member');
      },
    });
    await store().start(ROOM_ID, ROUND, 1);
    await expect(store().submit()).resolves.toBe('failed');
  });

  it('stops retrying when the round is left', async () => {
    const fake = fakeSupabase({
      submit_answers: () => {
        throw rpcFailure('network');
      },
    });
    await store().start(ROOM_ID, ROUND, 1);
    const done = store().submit();
    await jest.advanceTimersByTimeAsync(0);
    store().reset();
    await jest.advanceTimersByTimeAsync(10_000);
    await expect(done).resolves.toBe('idle');
    expect(fake.rpc).toHaveBeenCalledTimes(1);
  });

  it('stops a loop whose answer arrives after a new round started', async () => {
    let resolve: (v: unknown) => void = () => undefined;
    fakeSupabase({ submit_answers: () => new Promise((_r, j) => (resolve = j)) });
    await store().start(ROOM_ID, ROUND, 1);
    const done = store().submit();
    await jest.advanceTimersByTimeAsync(0);
    await store().start(ROOM_ID, OTHER_ROUND, 1);
    resolve(rpcFailure('network'));
    await expect(done).resolves.toBe('idle');
    expect(store().roundId).toBe(OTHER_ROUND);
  });

  it('does nothing without a round, and markSent ends the round', async () => {
    await expect(store().submit()).resolves.toBe('idle');
    await store().start(ROOM_ID, ROUND, 1);
    store().setAnswer(0, 'Ö');
    store().markSent();
    store().markSent();
    expect(store().status).toBe('sent');
    await jest.advanceTimersByTimeAsync(0);
    expect(await AsyncStorage.getItem(KEY)).toBeNull();
    store().setAnswer(0, 'x');
    await jest.advanceTimersByTimeAsync(0);
    expect(await AsyncStorage.getItem(KEY)).toBeNull();
  });

  it('reopen (BJ-376): only a sent sheet opens again, with a new key and a saved draft', async () => {
    await store().start(ROOM_ID, ROUND, 1);
    const first = store().idempotencyKey;
    store().reopen();
    expect(store()).toMatchObject({ status: 'idle', reopened: false, idempotencyKey: first });
    store().setAnswer(0, 'Ö');
    store().markSent();
    store().reopen();
    expect(store().status).toBe('idle');
    expect(store().reopened).toBe(true);
    expect(store().idempotencyKey).not.toBe(first);
    await jest.advanceTimersByTimeAsync(0);
    expect(await saved()).toEqual({ answers: ['Ö'], idempotencyKey: store().idempotencyKey });
    await store().start(ROOM_ID, OTHER_ROUND, 1);
    expect(store().reopened).toBe(false);
  });

  it('keeps what was typed while the draft loaded and ignores broken drafts', async () => {
    await AsyncStorage.setItem(KEY, JSON.stringify({ answers: ['A', 'B'], idempotencyKey: 'k' }));
    const loading = store().start(ROOM_ID, ROUND, 3);
    store().setAnswer(0, 'typed');
    await loading;
    expect(store().answers).toEqual(['typed', 'B', '']);
    expect(store().idempotencyKey).toBe('k');

    store().reset();
    for (const bad of ['{', '"x"', JSON.stringify({ answers: [1], idempotencyKey: 'k' })]) {
      await AsyncStorage.setItem(KEY, bad);
      await store().start(ROOM_ID, ROUND, 1);
      expect(store().idempotencyKey).not.toBe('k');
      store().reset();
    }
  });

  it('drops drafts of other rounds and keeps the same round on a second start', async () => {
    const old = answersStorageKey(ROOM_ID, OTHER_ROUND);
    await AsyncStorage.setItem(old, JSON.stringify({ answers: [], idempotencyKey: 'k' }));
    await AsyncStorage.setItem('bj.settings.v1', '{}');
    await store().start(ROOM_ID, ROUND, 1);
    expect(await AsyncStorage.getItem(old)).toBeNull();
    expect(await AsyncStorage.getItem('bj.settings.v1')).toBe('{}');
    store().setAnswer(0, 'Ö');
    await store().start(ROOM_ID, ROUND, 1);
    expect(store().answers).toEqual(['Ö']);
  });

  it('survives a failing storage', async () => {
    jest.spyOn(AsyncStorage, 'getAllKeys').mockRejectedValueOnce(new Error('disk'));
    jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('disk'));
    await store().start(ROOM_ID, ROUND, 1);
    store().setAnswer(0, 'Ö');
    await jest.advanceTimersByTimeAsync(0);
    expect(store().answers).toEqual(['Ö']);
  });

  it('counts filled answers like the server', () => {
    expect(filledCount(['Ö', ' ', '', ' Ål '])).toBe(2);
  });
});
