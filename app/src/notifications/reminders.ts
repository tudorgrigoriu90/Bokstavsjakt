import { activeSeasonalSets, seasonName } from '@bokstavsjakt/content';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { t, type Language } from '../i18n';
import { easProjectId, enableInvitePush } from './invitePush';
import { gameDate, parseTime } from '../lib/time';
import { dailyOf, useDailyStatus } from '../stores/dailyStatus';
import { useEntitlements } from '../stores/entitlements';
import { useRecentRooms } from '../stores/recentRooms';
import { useSettings } from '../stores/settings';

/**
 * Local daily-challenge reminders (FR-100, BJ-240, ADR-0005: no push token is ever requested or
 * stored). Opt-in: nothing is scheduled and no permission is asked until the player turns the
 * reminder on in Settings.
 *
 * A repeating trigger cannot skip a day, so the next `DAYS_AHEAD` days are scheduled as one-shot
 * notifications and re-planned whenever the settings or the daily status change (and on start):
 * - "Dagens utmaning väntar!" at the chosen time (default 18:00), not today if already played
 *   or the time has passed;
 * - "Din svit tar slut i kväll" at 21:00 today, only if the streak is ≥ 1 and today is unplayed;
 * - "Sista dagen för Jul" at the chosen time on the last day of an open season of the game
 *   country (BJ-452), once per season and not for Pro, who keep every season (FR-121);
 * - "Kvällsrunda?" at 19:30 on Fridays and Sundays when the separate friend reminder is on
 *   (BJ-453), not on a day with a room game already; tapping it opens room creation.
 */
export const DAYS_AHEAD = 7;
export const STREAK_WARNING_TIME = '21:00';
export const FRIEND_TIME = '19:30';
/** Friday and Sunday (`Date.getDay()`): evenings when friends are most likely free. */
export const FRIEND_DAYS: readonly number[] = [5, 0];
const FRIEND_KIND = 'friend_reminder';
const CHANNEL_ID = 'reminders';

export interface PlannedReminder {
  kind: 'daily' | 'streak' | 'season' | 'friend';
  date: Date;
  /** The season's name, for `season`. */
  name?: string;
}

/** The last day of an open season (local calendar). */
export interface SeasonEnd {
  name: string;
  month: number;
  day: number;
}

export interface PlanInput {
  now: Date;
  enabled: boolean;
  time: string;
  playedToday: boolean;
  streak: number;
  seasonEnds?: readonly SeasonEnd[];
  /** The evening friend reminder (BJ-453), independent of the daily one. */
  friendReminder?: boolean;
  /** When the player was last in a room (ms), to skip a day already played with friends. */
  lastRoomAt?: number | null;
}

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

function planFriend(now: Date, lastRoomAt: number | null): PlannedReminder[] {
  const minutes = parseTime(FRIEND_TIME) as number;
  const played = lastRoomAt !== null && sameDay(new Date(lastRoomAt), now);
  const plan: PlannedReminder[] = [];
  for (let offset = 0; offset < DAYS_AHEAD; offset++) {
    const date = at(now, minutes, offset);
    if (!FRIEND_DAYS.includes(date.getDay()) || date <= now) continue;
    if (offset === 0 && played) continue;
    plan.push({ kind: 'friend', date });
  }
  return plan;
}

function at(day: Date, minutes: number, offsetDays: number): Date {
  const d = new Date(day.getFullYear(), day.getMonth(), day.getDate() + offsetDays);
  d.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
  return d;
}

/** Pure planner: which notifications should be pending right now. */
export function planReminders({
  now,
  enabled,
  time,
  playedToday,
  streak,
  seasonEnds = [],
  friendReminder = false,
  lastRoomAt = null,
}: PlanInput): PlannedReminder[] {
  const friend = friendReminder ? planFriend(now, lastRoomAt) : [];
  if (!enabled) return friend;
  const minutes = parseTime(time) ?? (parseTime('18:00') as number);
  const plan: PlannedReminder[] = [];
  for (let offset = 0; offset < DAYS_AHEAD; offset++) {
    const date = at(now, minutes, offset);
    if (offset === 0 && (playedToday || date <= now)) continue;
    plan.push({ kind: 'daily', date });
  }
  const warning = at(now, parseTime(STREAK_WARNING_TIME) as number, 0);
  if (streak >= 1 && !playedToday && warning > now) plan.push({ kind: 'streak', date: warning });
  for (const end of seasonEnds) {
    for (let offset = 0; offset < DAYS_AHEAD; offset++) {
      const date = at(now, minutes, offset);
      if (date.getMonth() + 1 !== end.month || date.getDate() !== end.day) continue;
      if (date > now) plan.push({ kind: 'season', date, name: end.name });
      break;
    }
  }
  return [...plan, ...friend].sort((a, b) => a.date.getTime() - b.date.getTime());
}

/** Asks for the OS permission only if it is not granted yet. Returns whether it is granted. */
export async function requestNotificationPermission(): Promise<boolean> {
  try {
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) return true;
    if (!current.canAskAgain) return false;
    const next = await Notifications.requestPermissionsAsync();
    return next.granted;
  } catch {
    return false;
  }
}

/**
 * The one-time permission ask (BJ-488, BJ-489): every notification is on by default (owner
 * decision 2026-12-17), so the OS is asked once, from Home after the first finished game, when the
 * player knows what the game is. A "no" turns them all off so Settings shows the truth; a "yes"
 * also registers this device for invite pushes (off again if that cannot work). Returns whether
 * it asked.
 */
export async function askNotificationsOnce(
  lang: Language,
  projectId: string | null = easProjectId(),
): Promise<boolean> {
  const s = useSettings.getState();
  if (s.notificationsAsked || !(s.reminderEnabled || s.friendReminder || s.invitePush)) {
    return false;
  }
  s.update({ notificationsAsked: true });
  if (!(await requestNotificationPermission())) {
    useSettings
      .getState()
      .update({ reminderEnabled: false, friendReminder: false, invitePush: false });
    return true;
  }
  if (useSettings.getState().invitePush && (await enableInvitePush(lang, projectId)) !== 'ok') {
    useSettings.getState().update({ invitePush: false });
  }
  return true;
}

function content(item: PlannedReminder): {
  title: string;
  body: string;
  data?: Record<string, string>;
} {
  if (item.kind === 'friend') {
    return {
      title: t('notifications.friendTitle'),
      body: t('notifications.friendBody'),
      data: { kind: FRIEND_KIND },
    };
  }
  if (item.kind === 'season') {
    return {
      title: t('notifications.seasonTitle'),
      body: t('notifications.seasonEnds', { name: item.name ?? '' }),
    };
  }
  return {
    title: t('notifications.title'),
    body: item.kind === 'daily' ? t('notifications.daily') : t('notifications.streak'),
  };
}

/** Cancels everything we scheduled and schedules the current plan. Never throws. */
export async function applyReminders(plan: readonly PlannedReminder[]): Promise<void> {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
    if (plan.length === 0) return;
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
        name: t('notifications.channel'),
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }
    for (const item of plan) {
      await Notifications.scheduleNotificationAsync({
        content: content(item),
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: item.date,
          channelId: CHANNEL_ID,
        },
      });
    }
  } catch {
    // Scheduling is best effort: a failure must never break the app (retried on next change).
  }
}

function lastRoomAt(): number | null {
  const times = useRecentRooms.getState().rooms.map((r) => r.at);
  return times.length > 0 ? Math.max(...times) : null;
}

/** Re-plans from the current stores. */
export function refreshReminders(now: Date = new Date()): Promise<void> {
  const s = useSettings.getState();
  // The reminder is about the game country's challenge (OQ-70).
  const daily = dailyOf(useDailyStatus.getState().byLang, s.gameLanguage);
  return applyReminders(
    planReminders({
      now,
      enabled: s.reminderEnabled,
      time: s.reminderTime,
      playedToday: daily.lastPlayedDate === gameDate(now, s.gameLanguage),
      streak: daily.streak,
      seasonEnds: useEntitlements.getState().pro
        ? []
        : activeSeasonalSets(s.gameLanguage, now).map((set) => ({
            name: seasonName(set, s.language),
            month: set.window.to.month,
            day: set.window.to.day,
          })),
      friendReminder: s.friendReminder,
      lastRoomAt: lastRoomAt(),
    }),
  );
}

/** Keeps the schedule in step with Settings and the daily status. Returns a stop function. */
export function startReminderSync(): () => void {
  let last = '';
  const run = () => {
    const s = useSettings.getState();
    const d = dailyOf(useDailyStatus.getState().byLang, s.gameLanguage);
    // Language changes the text and the country the day, so both are part of the key.
    const key = [
      s.reminderEnabled,
      s.reminderTime,
      s.language,
      s.gameLanguage,
      d.lastPlayedDate,
      d.streak,
      useEntitlements.getState().pro,
      s.friendReminder,
      lastRoomAt(),
    ].join('|');
    if (key === last) return;
    last = key;
    void refreshReminders();
  };
  run();
  const unsubSettings = useSettings.subscribe(run);
  const unsubDaily = useDailyStatus.subscribe(run);
  const unsubPro = useEntitlements.subscribe(run);
  const unsubRooms = useRecentRooms.subscribe(run);
  return () => {
    unsubSettings();
    unsubDaily();
    unsubPro();
    unsubRooms();
  };
}

/** Opens room creation when the evening friend reminder is tapped (also one that started the app). */
export function startReminderTapListener(open: () => void): () => void {
  const handle = (response: Notifications.NotificationResponse | null) => {
    const data = response?.notification.request.content.data as { kind?: unknown } | undefined;
    if (data?.kind === FRIEND_KIND) open();
  };
  Notifications.getLastNotificationResponseAsync().then(handle, () => undefined);
  const sub = Notifications.addNotificationResponseReceivedListener(handle);
  return () => sub.remove();
}
