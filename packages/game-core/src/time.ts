import type { LanguageInput } from './languages';
import { resolveLanguage } from './languages';

/** Day of month (UTC) of the last Sunday of `month` (1–12). */
function lastSunday(year: number, month: number): number {
  const last = new Date(Date.UTC(year, month, 0));
  return last.getUTCDate() - last.getUTCDay();
}

/**
 * True while EU summer time is on: from 01:00 UTC on the last Sunday of March to 01:00 UTC on the
 * last Sunday of October, the same instant in every EU time zone.
 */
export function isEuSummerTime(date: Date): boolean {
  const year = date.getUTCFullYear();
  const start = Date.UTC(year, 2, lastSunday(year, 3), 1);
  const end = Date.UTC(year, 9, lastSunday(year, 10), 1);
  const t = date.getTime();
  return t >= start && t < end;
}

/**
 * UTC offset in minutes of a country's time zone at an instant: the registry's standard offset
 * (sv 60, ro 120) plus the EU summer hour. Computed by hand so the result is the same on Hermes,
 * Node and Postgres (`at time zone`) without ICU time-zone data. Every country in the registry
 * follows the EU rule; a country that does not needs a rule field in its registry file first.
 */
export function utcOffsetMinutes(date: Date, lang: LanguageInput): number {
  return resolveLanguage(lang).utcOffsetMinutes + (isEuSummerTime(date) ? 60 : 0);
}

/** The calendar date of an instant in the country of `lang` (its daily-challenge day). */
export function localDate(
  date: Date,
  lang: LanguageInput,
): { year: number; month: number; day: number } {
  const local = new Date(date.getTime() + utcOffsetMinutes(date, lang) * 60_000);
  return {
    year: local.getUTCFullYear(),
    month: local.getUTCMonth() + 1,
    day: local.getUTCDate(),
  };
}

/** `localDate` as `YYYY-MM-DD`, the format of the daily challenge date (docs/API.md). */
export function localDateString(date: Date, lang: LanguageInput): string {
  const { year, month, day } = localDate(date, lang);
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${String(year).padStart(4, '0')}-${two(month)}-${two(day)}`;
}
