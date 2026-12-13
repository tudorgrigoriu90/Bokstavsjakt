import * as Notifications from 'expo-notifications';
import { Linking } from 'react-native';

/**
 * Hours between two showings of the Pro benefits carousel (BJ-470). The owner asked for "every
 * time a player without Pro opens the app"; 0 does that. Raising it (e.g. to 24) is the one
 * change needed if it proves too much (OQ-251).
 */
export const PRO_PROMO_COOLDOWN_HOURS = 0;

const HOUR_MS = 3_600_000;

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

/** True when the cooldown since the last showing has passed. */
export function promoDue(
  lastShownAt: number | null,
  now: number,
  cooldownHours: number = PRO_PROMO_COOLDOWN_HOURS,
): boolean {
  return lastShownAt === null || now - lastShownAt >= cooldownHours * HOUR_MS;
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
