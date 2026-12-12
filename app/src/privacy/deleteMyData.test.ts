import AsyncStorage from '@react-native-async-storage/async-storage';

import { ApiError } from '@/api/errors';
import { useAnalyticsId } from '@/stores/analyticsId';
import { useDailyDraft } from '@/stores/dailyDraft';
import { useDailyStatus } from '@/stores/dailyStatus';
import { useGameHistory } from '@/stores/gameHistory';
import { useOnboarding } from '@/stores/onboarding';
import { useRoom } from '@/stores/room';
import { useSession } from '@/stores/session';
import { DEFAULT_SETTINGS, useSettings } from '@/stores/settings';
import { useSolo } from '@/stores/solo';
import { useStatsCache } from '@/stores/statsCache';

import { fakeSupabase, resetStores, rpcFailure, testProfile } from '../../test/utils';
import { deleteMyDataEverywhere, wipeLocalData } from './deleteMyData';

function fillDevice() {
  useSettings.setState({ language: 'en', analyticsConsent: true, reminderEnabled: true });
  useOnboarding.setState({ done: { language: true, intro: true, profile: true } });
  useAnalyticsId.setState({ id: 'abc' });
  useDailyStatus.setState({
    byLang: {
      sv: { lastPlayedDate: '2026-12-01', streak: 3 },
      ro: { lastPlayedDate: null, streak: 0 },
    },
  });
  useDailyDraft.setState({
    draft: { date: '2026-12-01', answers: ['x'], idempotencyKey: 'k', deadline: 1 },
  });
  useStatsCache.getState().save(
    {
      gamesPlayed: 1,
      wins: 1,
      averageRoundPoints: 1,
      bestRound: 1,
      mostUsedLetter: 'A',
      dailyStreak: 3,
    },
    1,
  );
  useSession.setState({ status: 'ready', userId: 'u1', profile: testProfile() });
}

function expectWiped() {
  expect(useSettings.getState()).toMatchObject(DEFAULT_SETTINGS);
  expect(useOnboarding.getState().done).toEqual({});
  expect(useAnalyticsId.getState().id).toBeNull();
  expect(useDailyStatus.getState().byLang.sv).toMatchObject({ lastPlayedDate: null, streak: 0 });
  expect(useDailyDraft.getState().draft).toBeNull();
  expect(useStatsCache.getState().stats).toBeNull();
  expect(useGameHistory.getState().rounds).toEqual([]);
  expect(useRoom.getState().data).toBeNull();
  expect(useSolo.getState()).toEqual(useSolo.getInitialState());
}

afterEach(() => resetStores());

describe('wipeLocalData (BJ-251 AC4)', () => {
  it('resets every store, signs out locally and empties AsyncStorage', async () => {
    const { auth } = fakeSupabase();
    fillDevice();
    await AsyncStorage.setItem('sb-auth-token', 'secret');
    await wipeLocalData();
    expectWiped();
    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
    expect(await AsyncStorage.getAllKeys()).toEqual([]);
    expect(useSession.getState()).toMatchObject({ userId: null, profile: null });
  });

  it('still clears the device when the local sign-out fails', async () => {
    const { auth } = fakeSupabase();
    auth.signOut.mockRejectedValueOnce(new Error('boom'));
    fillDevice();
    await wipeLocalData();
    expectWiped();
  });
});

describe('deleteMyDataEverywhere', () => {
  it('deletes on the server first, then wipes the device and starts a new session', async () => {
    const order: string[] = [];
    const fake = fakeSupabase({
      delete_my_data: () => {
        order.push('server');
        return { ok: true };
      },
      ensure_profile: () => testProfile({ userId: '00000000-0000-4000-8000-000000000002' }),
    });
    fake.auth.signOut.mockImplementation(async () => {
      order.push('signOut');
      return { error: null };
    });
    fillDevice();
    await deleteMyDataEverywhere();
    expect(order).toEqual(['server', 'signOut']);
    expectWiped();
    expect(useSession.getState().status).toBe('ready');
    expect(fake.auth.signInAnonymously).toHaveBeenCalled();
  });

  it('offline: throws and leaves everything in place', async () => {
    fakeSupabase({
      delete_my_data: () => {
        throw new Error('Network request failed');
      },
    });
    fillDevice();
    await expect(deleteMyDataEverywhere()).rejects.toBeInstanceOf(ApiError);
    expect(useDailyStatus.getState().byLang.sv?.streak).toBe(3);
    expect(useSession.getState().userId).toBe('u1');
  });

  it('a server error is passed on', async () => {
    fakeSupabase({
      delete_my_data: () => {
        throw rpcFailure('not_authenticated');
      },
    });
    await expect(deleteMyDataEverywhere()).rejects.toMatchObject({ code: 'not_authenticated' });
  });
});
