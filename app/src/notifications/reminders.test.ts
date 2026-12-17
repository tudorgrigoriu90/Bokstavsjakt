import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { fakeSupabase, resetStores } from '../../test/utils';
import { useDailyStatus } from '../stores/dailyStatus';
import { useEntitlements } from '../stores/entitlements';
import { useSettings } from '../stores/settings';
import {
  applyReminders,
  askNotificationsOnce,
  DAYS_AHEAD,
  planReminders,
  refreshReminders,
  requestNotificationPermission,
  startReminderSync,
  startReminderTapListener,
} from './reminders';
import { useRecentRooms } from '../stores/recentRooms';

const N = jest.mocked(Notifications);

// Local time on the test machine; the planner only uses local wall-clock times.
const local = (y: number, mo: number, d: number, h: number, mi = 0) =>
  new Date(y, mo - 1, d, h, mi);

// These tests start from notifications off (on by default since BJ-489) to drive the toggles.
const notificationsOff = () =>
  useSettings.setState({ reminderEnabled: false, friendReminder: false, invitePush: false });
beforeEach(notificationsOff);

afterEach(() => {
  resetStores();
  useDailyStatus.setState({
    byLang: { sv: { lastPlayedDate: null, streak: 0 }, ro: { lastPlayedDate: null, streak: 0 } },
  });
  jest.clearAllMocks();
});

describe('planReminders', () => {
  const base = { enabled: true, time: '18:00', playedToday: false, streak: 0 };

  it('plans nothing when the reminder is off (opt-in)', () => {
    expect(planReminders({ ...base, enabled: false, now: local(2026, 12, 3, 9) })).toEqual([]);
  });

  it('plans the chosen time today and the next days', () => {
    const plan = planReminders({ ...base, now: local(2026, 12, 3, 9) });
    expect(plan).toHaveLength(DAYS_AHEAD);
    expect(plan[0]).toEqual({ kind: 'daily', date: local(2026, 12, 3, 18) });
    expect(plan[DAYS_AHEAD - 1]?.date).toEqual(local(2026, 12, 9, 18));
  });

  it('skips today when it is already played or the time has passed', () => {
    const played = planReminders({ ...base, playedToday: true, now: local(2026, 12, 3, 9) });
    expect(played[0]?.date).toEqual(local(2026, 12, 4, 18));
    expect(played).toHaveLength(DAYS_AHEAD - 1);
    const late = planReminders({ ...base, now: local(2026, 12, 3, 18, 30) });
    expect(late[0]?.date).toEqual(local(2026, 12, 4, 18));
  });

  it('warns at 21:00 only with a streak and an unplayed day', () => {
    const now = local(2026, 12, 3, 19);
    const warn = planReminders({ ...base, streak: 3, now });
    expect(warn).toContainEqual({ kind: 'streak', date: local(2026, 12, 3, 21) });
    expect(planReminders({ ...base, streak: 0, now }).some((p) => p.kind === 'streak')).toBe(false);
    expect(
      planReminders({ ...base, streak: 3, playedToday: true, now }).some(
        (p) => p.kind === 'streak',
      ),
    ).toBe(false);
    expect(
      planReminders({ ...base, streak: 3, now: local(2026, 12, 3, 21, 5) }).some(
        (p) => p.kind === 'streak',
      ),
    ).toBe(false);
  });

  it('sorts by time, uses the custom time and falls back to 18:00 on bad input', () => {
    const plan = planReminders({ ...base, time: '07:30', streak: 1, now: local(2026, 12, 3, 6) });
    expect(plan[0]?.date).toEqual(local(2026, 12, 3, 7, 30));
    expect(plan[1]).toEqual({ kind: 'streak', date: local(2026, 12, 3, 21) });
    expect(planReminders({ ...base, time: 'x', now: local(2026, 12, 3, 9) })[0]?.date).toEqual(
      local(2026, 12, 3, 18),
    );
  });

  it('crosses month boundaries', () => {
    const plan = planReminders({ ...base, now: local(2026, 12, 30, 20) });
    expect(plan[0]?.date).toEqual(local(2026, 12, 31, 18));
    expect(plan[1]?.date).toEqual(local(2027, 1, 1, 18));
  });
});

describe('season-end reminder (BJ-452)', () => {
  const base = { enabled: true, time: '18:00', playedToday: true, streak: 0 };
  const jul = [{ name: 'Jul', month: 12, day: 31 }];

  it('reminds once, at the reminder time on the last day of the season', () => {
    const plan = planReminders({ ...base, seasonEnds: jul, now: local(2026, 12, 28, 9) });
    expect(plan.filter((p) => p.kind === 'season')).toEqual([
      { kind: 'season', date: local(2026, 12, 31, 18), name: 'Jul' },
    ]);
  });

  it('nothing when the end is beyond the planned days, already past, or reminders are off', () => {
    const season = (now: Date, enabled = true) =>
      planReminders({ ...base, enabled, seasonEnds: jul, now }).filter((p) => p.kind === 'season');
    expect(season(local(2026, 12, 10, 9))).toEqual([]);
    expect(season(local(2026, 12, 31, 19))).toEqual([]);
    expect(season(local(2026, 12, 28, 9), false)).toEqual([]);
  });

  it('names the season in the notification', async () => {
    await applyReminders([{ kind: 'season', date: local(2026, 12, 31, 18), name: 'Jul' }]);
    expect(N.scheduleNotificationAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        content: {
          title: 'Sista chansen',
          body: 'Sista dagen för Jul – spela kategorierna innan de försvinner!',
        },
      }),
    );
  });

  it("uses the game country's open seasons, and none for Pro (they keep every season)", async () => {
    const now = new Date('2026-12-29T08:00:00Z');
    useSettings.setState({ reminderEnabled: true, reminderTime: '18:00' });
    await refreshReminders(now);
    const bodies = () =>
      N.scheduleNotificationAsync.mock.calls.map((c) => (c[0].content as { body: string }).body);
    expect(bodies()).toContain('Sista dagen för Jul – spela kategorierna innan de försvinner!');
    jest.clearAllMocks();
    useEntitlements.setState({ pro: true });
    await refreshReminders(now);
    expect(bodies().some((b) => b.startsWith('Sista dagen'))).toBe(false);
  });
});

describe('evening reminder to play with a friend (BJ-453)', () => {
  const base = { enabled: false, time: '18:00', playedToday: false, streak: 0 };
  const friend = (
    now: Date,
    extra: { friendReminder?: boolean; lastRoomAt?: number | null } = {},
  ) =>
    planReminders({ ...base, friendReminder: true, lastRoomAt: null, now, ...extra }).filter(
      (p) => p.kind === 'friend',
    );

  it('at 19:30 on Fridays and Sundays only, even with the daily reminder off', () => {
    // Thursday 3 December 2026: the next 7 days hold Friday 4 and Sunday 6.
    expect(friend(local(2026, 12, 3, 9))).toEqual([
      { kind: 'friend', date: local(2026, 12, 4, 19, 30) },
      { kind: 'friend', date: local(2026, 12, 6, 19, 30) },
    ]);
  });

  it('off by default, and not on a day the player already played a room game', () => {
    expect(friend(local(2026, 12, 3, 9), { friendReminder: false })).toEqual([]);
    const friday = local(2026, 12, 4, 12);
    const played = friend(friday, { lastRoomAt: local(2026, 12, 4, 10).getTime() });
    expect(played.map((p) => p.date)).toEqual([local(2026, 12, 6, 19, 30)]);
    const yesterday = friend(friday, { lastRoomAt: local(2026, 12, 3, 22).getTime() });
    expect(yesterday[0]?.date).toEqual(local(2026, 12, 4, 19, 30));
    expect(friend(local(2026, 12, 4, 20))[0]?.date).toEqual(local(2026, 12, 6, 19, 30));
  });

  it('says so and opens room creation when tapped', async () => {
    await applyReminders([{ kind: 'friend', date: local(2026, 12, 4, 19, 30) }]);
    expect(N.scheduleNotificationAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        content: {
          title: 'Kvällsrunda?',
          body: 'Starta ett rum och bjud in en vän – det tar en minut.',
          data: { kind: 'friend_reminder' },
        },
      }),
    );
    const open = jest.fn();
    let tap: ((r: unknown) => void) | undefined;
    N.addNotificationResponseReceivedListener.mockImplementationOnce((fn) => {
      tap = fn as (r: unknown) => void;
      return { remove: jest.fn() };
    });
    N.getLastNotificationResponseAsync.mockResolvedValueOnce(null as never);
    const stop = startReminderTapListener(open);
    const response = (data: unknown) => ({ notification: { request: { content: { data } } } });
    tap?.(response({ kind: 'room_invite', code: 'ABC234' }));
    expect(open).not.toHaveBeenCalled();
    tap?.(response({ kind: 'friend_reminder' }));
    expect(open).toHaveBeenCalledTimes(1);
    stop();
  });

  it('follows the setting and the last room game', async () => {
    useSettings.setState({ friendReminder: false });
    const stop = startReminderSync();
    await new Promise((r) => setTimeout(r, 0));
    expect(N.scheduleNotificationAsync).not.toHaveBeenCalled();
    useSettings.getState().update({ friendReminder: true });
    await new Promise((r) => setTimeout(r, 0));
    expect(N.scheduleNotificationAsync).toHaveBeenCalled();
    const calls = N.cancelAllScheduledNotificationsAsync.mock.calls.length;
    useRecentRooms.setState({ rooms: [{ code: 'ABC234', hostName: 'A', at: Date.now() }] });
    expect(N.cancelAllScheduledNotificationsAsync.mock.calls.length).toBe(calls + 1);
    stop();
  });
});

describe('requestNotificationPermission', () => {
  it('returns true without asking when already granted', async () => {
    N.getPermissionsAsync.mockResolvedValueOnce({ granted: true, canAskAgain: true } as never);
    await expect(requestNotificationPermission()).resolves.toBe(true);
    expect(N.requestPermissionsAsync).not.toHaveBeenCalled();
  });

  it('asks the OS when it may, and respects a permanent no', async () => {
    await expect(requestNotificationPermission()).resolves.toBe(true);
    expect(N.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    N.getPermissionsAsync.mockResolvedValueOnce({ granted: false, canAskAgain: false } as never);
    await expect(requestNotificationPermission()).resolves.toBe(false);
    expect(N.requestPermissionsAsync).toHaveBeenCalledTimes(1);
  });

  it('treats errors as not granted', async () => {
    N.getPermissionsAsync.mockRejectedValueOnce(new Error('boom'));
    await expect(requestNotificationPermission()).resolves.toBe(false);
  });
});

describe('askNotificationsOnce (BJ-488, BJ-489)', () => {
  beforeEach(() => {
    useSettings.setState({ reminderEnabled: true, friendReminder: true, invitePush: true });
    fakeSupabase({ set_push_token: () => ({ ok: true }) });
  });

  it('asks the OS once; a yes keeps every notification on and registers invite pushes', async () => {
    N.getPermissionsAsync
      .mockResolvedValueOnce({ granted: false, canAskAgain: true } as never)
      .mockResolvedValueOnce({ granted: true, canAskAgain: true } as never);
    await expect(askNotificationsOnce('sv', 'proj')).resolves.toBe(true);
    expect(N.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(N.getExpoPushTokenAsync).toHaveBeenCalledTimes(1);
    expect(useSettings.getState()).toMatchObject({
      reminderEnabled: true,
      friendReminder: true,
      invitePush: true,
      notificationsAsked: true,
    });
    await expect(askNotificationsOnce('sv', 'proj')).resolves.toBe(false);
    expect(N.requestPermissionsAsync).toHaveBeenCalledTimes(1);
  });

  it('a no turns every notification off, so Settings tells the truth', async () => {
    N.requestPermissionsAsync.mockResolvedValueOnce({ granted: false } as never);
    await askNotificationsOnce('sv', 'proj');
    expect(useSettings.getState()).toMatchObject({
      reminderEnabled: false,
      friendReminder: false,
      invitePush: false,
      notificationsAsked: true,
    });
  });

  it('invite pushes that cannot register turn off; the reminders stay on', async () => {
    await askNotificationsOnce('sv', null);
    expect(useSettings.getState()).toMatchObject({
      reminderEnabled: true,
      friendReminder: true,
      invitePush: false,
    });
  });

  it('does not ask when the player turned every notification off', async () => {
    useSettings
      .getState()
      .update({ reminderEnabled: false, friendReminder: false, invitePush: false });
    await expect(askNotificationsOnce('sv', 'proj')).resolves.toBe(false);
    expect(N.getPermissionsAsync).not.toHaveBeenCalled();
  });
});

describe('applyReminders', () => {
  it('cancels everything first and schedules Swedish one-shot notifications', async () => {
    const date = local(2026, 12, 3, 18);
    await applyReminders([
      { kind: 'daily', date },
      { kind: 'streak', date: local(2026, 12, 3, 21) },
    ]);
    expect(N.cancelAllScheduledNotificationsAsync).toHaveBeenCalled();
    expect(N.scheduleNotificationAsync).toHaveBeenCalledWith({
      content: { title: 'Dagens utmaning', body: 'Dagens utmaning väntar! Bokstaven är redo.' },
      trigger: { type: 'date', date, channelId: 'reminders' },
    });
    expect(N.scheduleNotificationAsync).toHaveBeenLastCalledWith(
      expect.objectContaining({
        content: expect.objectContaining({
          body: 'Din svit tar slut i kväll – hinner du en runda?',
        }),
      }),
    );
  });

  it('creates the Android channel and only cancels for an empty plan', async () => {
    const os = Platform.OS;
    Platform.OS = 'android';
    await applyReminders([{ kind: 'daily', date: local(2026, 12, 3, 18) }]);
    expect(N.setNotificationChannelAsync).toHaveBeenCalledWith('reminders', {
      name: 'Påminnelser',
      importance: 3,
    });
    jest.clearAllMocks();
    await applyReminders([]);
    expect(N.cancelAllScheduledNotificationsAsync).toHaveBeenCalled();
    expect(N.scheduleNotificationAsync).not.toHaveBeenCalled();
    Platform.OS = os;
  });

  it('never throws', async () => {
    N.cancelAllScheduledNotificationsAsync.mockRejectedValueOnce(new Error('x'));
    await expect(applyReminders([])).resolves.toBeUndefined();
  });
});

describe('refreshReminders / startReminderSync', () => {
  it('uses the Stockholm day to know whether today is played', async () => {
    const now = new Date('2026-12-03T08:00:00Z');
    useSettings.setState({ reminderEnabled: true, reminderTime: '23:59', friendReminder: false });
    useDailyStatus.setState({
      byLang: {
        sv: { lastPlayedDate: '2026-12-03', streak: 2 },
        ro: { lastPlayedDate: null, streak: 0 },
      },
    });
    await refreshReminders(now);
    expect(N.scheduleNotificationAsync).toHaveBeenCalledTimes(DAYS_AHEAD - 1);
  });

  it("uses the game country's day and status (BJ-358)", async () => {
    // 22:30 UTC is already 3 December in Bucharest, still 2 December in Stockholm.
    const now = new Date('2026-12-02T22:30:00Z');
    useSettings.setState({
      reminderEnabled: true,
      reminderTime: '23:59',
      gameLanguage: 'ro',
      friendReminder: false,
    });
    useDailyStatus.setState({
      byLang: {
        sv: { lastPlayedDate: null, streak: 0 },
        ro: { lastPlayedDate: '2026-12-03', streak: 2 },
      },
    });
    await refreshReminders(now);
    expect(N.scheduleNotificationAsync).toHaveBeenCalledTimes(DAYS_AHEAD - 1);
  });

  it('re-plans when the setting or the daily status changes, and turning off cancels all', async () => {
    useSettings.setState({ friendReminder: false });
    const stop = startReminderSync();
    await Promise.resolve();
    expect(N.cancelAllScheduledNotificationsAsync).toHaveBeenCalledTimes(1);
    expect(N.scheduleNotificationAsync).not.toHaveBeenCalled();
    useSettings.getState().update({ reminderEnabled: true });
    await new Promise((r) => setTimeout(r, 0));
    expect(N.scheduleNotificationAsync).toHaveBeenCalled();
    useSettings.getState().update({ sound: false }); // unrelated: no re-plan
    expect(N.cancelAllScheduledNotificationsAsync).toHaveBeenCalledTimes(2);
    useDailyStatus.getState().setStatus('sv', { lastPlayedDate: '2026-01-01', streak: 1 });
    expect(N.cancelAllScheduledNotificationsAsync).toHaveBeenCalledTimes(3);
    useSettings.getState().update({ reminderEnabled: false });
    await new Promise((r) => setTimeout(r, 0));
    expect(N.cancelAllScheduledNotificationsAsync).toHaveBeenCalledTimes(4);
    stop();
    useSettings.getState().update({ reminderEnabled: true });
    expect(N.cancelAllScheduledNotificationsAsync).toHaveBeenCalledTimes(4);
  });
});
