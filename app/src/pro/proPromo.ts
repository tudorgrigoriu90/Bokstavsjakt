import * as Notifications from 'expo-notifications';
import { Linking } from 'react-native';

/**
 * Days between two showings of the Pro benefits carousel (BJ-491, owner 2026-12-17: every open
 * was too much). Each showing waits longer than the last: 3, 7, 14, then every 30 days. It never
 * shows before the first finished game.
 */
export const PRO_PROMO_GAPS_DAYS: readonly number[] = [3, 7, 14, 30];

const DAY_MS = 86_400_000;

/** The route this launch of the app opened on, and whether the promo was already considered. */
let launchRoute: string | null = null;
let considered = false;

/** Called by the root layout with the first route of this launch; later routes are ignored. */
export function noteLaunchRoute(pathname: string): void {
  launchRoute ??= pathname;
}

export function resetProPromoForTests(): void {
  launchRoute = null;
  considered = false;
}

/** True when the gap after the `shownCount`-th showing (last at `lastShownAt`) has passed. */
export function promoDue(lastShownAt: number | null, shownCount: number, now: number): boolean {
  if (lastShownAt === null) return true;
  const gaps = PRO_PROMO_GAPS_DAYS;
  const days = gaps[Math.min(Math.max(shownCount, 1), gaps.length) - 1] ?? 30;
  return now - lastShownAt >= days * DAY_MS;
}

/** A link (invite, deep link) or a tapped notification opened the app. */
async function openedFromOutside(): Promise<boolean> {
  const [url, response] = await Promise.all([
    Linking.getInitialURL().catch(() => null),
    Notifications.getLastNotificationResponseAsync().catch(() => null),
  ]);
  return Boolean(url) || Boolean(response);
}

/**
 * Whether this launch may show the promo: it opened on Home (so never before or right after
 * onboarding, nor on an invite link) and no link or notification opened it. Answers true at most
 * once per launch; the caller still checks Pro, age and the cooldown.
 */
export async function shouldShowPromoThisLaunch(): Promise<boolean> {
  if (considered || launchRoute !== '/') return false;
  considered = true;
  return !(await openedFromOutside());
}
