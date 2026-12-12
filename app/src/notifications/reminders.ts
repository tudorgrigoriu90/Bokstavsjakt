import { activeSeasonalSets, labelIn } from '@bokstavsjakt/content';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { t } from '../i18n';
import { gameDate, parseTime } from '../lib/time';
import { useDailyStatus } from '../stores/dailyStatus';
import { useEntitlements } from '../stores/entitlements';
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
 *   country (BJ-452), once per season and not for Pro, who keep every season (FR-121).
 */
export const DAYS_AHEAD = 7;
export const STREAK_WARNING_TIME = '21:00';
const CHANNEL_ID = 'reminders';

export interface PlannedReminder {
  kind: 'daily' | 'streak' | 'season';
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
}: PlanInput): PlannedReminder[] {
  if (!enabled) return [];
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
  return plan.sort((a, b) => a.date.getTime() - b.date.getTime());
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

function content(item: PlannedReminder): { title: string; body: string } {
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

/** Re-plans from the current stores. */
export function refreshReminders(now: Date = new Date()): Promise<void> {
  const s = useSettings.getState();
  // The reminder is about the game country's challenge (OQ-70).
  const daily = useDailyStatus.getState().byLang[s.gameLanguage];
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
            name: labelIn(set.name, s.language),
            month: set.window.to.month,
            day: set.window.to.day,
          })),
    }),
  );
}

/** Keeps the schedule in step with Settings and the daily status. Returns a stop function. */
export function startReminderSync(): () => void {
  let last = '';
  const run = () => {
    const s = useSettings.getState();
    const d = useDailyStatus.getState().byLang[s.gameLanguage];
    // Language changes the text and the country the day, so both are part of the key.
    const key = [
      s.reminderEnabled,
      s.reminderTime,
      s.language,
      s.gameLanguage,
      d.lastPlayedDate,
      d.streak,
      useEntitlements.getState().pro,
    ].join('|');
    if (key === last) return;
    last = key;
    void refreshReminders();
  };
  run();
  const unsubSettings = useSettings.subscribe(run);
  const unsubDaily = useDailyStatus.subscribe(run);
  const unsubPro = useEntitlements.subscribe(run);
  return () => {
    unsubSettings();
    unsubDaily();
    unsubPro();
  };
}
