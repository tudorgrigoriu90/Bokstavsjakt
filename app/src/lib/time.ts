import { DEFAULT_GAME_LANGUAGE, countryOf, type GameLanguage } from '../countries';

/** "HH:MM" helpers for the reminder time (local wall-clock time, 24 h). */

const MINUTES_PER_DAY = 24 * 60;
const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** Minutes after midnight, or `null` for a malformed value. */
export function parseTime(value: string): number | null {
  const m = HHMM.exec(value);
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

export function formatTime(minutes: number): string {
  const wrapped = ((Math.round(minutes) % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** Shifts a time by `delta` minutes, wrapping around midnight; bad input falls back to `fallback`. */
export function shiftTime(value: string, delta: number, fallback = '18:00'): string {
  return formatTime((parseTime(value) ?? (parseTime(fallback) as number)) + delta);
}

/** The game country's time zone (the registry's `timeZone`, OQ-70), for times shown to the player. */
export function timeZoneOf(lang: GameLanguage): string {
  return countryOf(lang).timeZone;
}

/** A country's daily-challenge day (YYYY-MM-DD) for an instant (docs/API.md). */
export function gameDate(now: Date, lang: GameLanguage): string {
  // The sv-SE locale formats dates as YYYY-MM-DD; it is a format here, not a country.
  return now.toLocaleDateString('sv-SE', { timeZone: timeZoneOf(lang) });
}

/** The default country's daily-challenge day (YYYY-MM-DD), e.g. for file names. */
export function stockholmDate(now: Date): string {
  return gameDate(now, DEFAULT_GAME_LANGUAGE);
}
