import type { LanguageInput } from './languages';
import { resolveLanguage } from './languages';

/** Brand name at the start of the share text (D1: rename here if the final name changes). */
export const SHARE_TITLE = 'Kubi';

export type ShareSquare = '🟩' | '🟨' | '⬜';

/**
 * One square per category (FR-075): 🟩 for a unique / rare answer (10 or 15 p), 🟨 for a shared
 * or common one (1–9 p: 5 shared, 7 or 4 daily rarity), ⬜ for 0 p (invalid, empty, wrong letter).
 */
export function shareSquare(points: number): ShareSquare {
  if (points >= 10) return '🟩';
  return points > 0 ? '🟨' : '⬜';
}

const CALENDAR_DAY = /^(\d{4})-(\d{2})-(\d{2})$/u;

/**
 * "1 dec" in the language's time zone and month names. A `YYYY-MM-DD` string is already a
 * calendar day (the daily challenge date) and is used as-is; a timestamp or Date is converted to
 * the language's time zone (sv: Europe/Stockholm) first.
 */
export function formatShareDate(date: string | Date, lang: LanguageInput): string {
  const def = resolveLanguage(lang);
  const day = typeof date === 'string' ? CALENDAR_DAY.exec(date) : null;
  let month: number;
  let dayOfMonth: number;
  if (day !== null) {
    month = Number(day[2]);
    dayOfMonth = Number(day[3]);
  } else {
    const instant = typeof date === 'string' ? new Date(date) : date;
    if (Number.isNaN(instant.getTime())) throw new RangeError(`invalid date: ${String(date)}`);
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: def.timeZone,
      month: 'numeric',
      day: 'numeric',
    }).formatToParts(instant);
    month = Number(parts.find((p) => p.type === 'month')?.value);
    dayOfMonth = Number(parts.find((p) => p.type === 'day')?.value);
  }
  const name = def.monthsShort[month - 1];
  if (name === undefined || dayOfMonth < 1 || dayOfMonth > 31) {
    throw new RangeError(`invalid date: ${String(date)}`);
  }
  return def.dateFormat.replace('{day}', String(dayOfMonth)).replace('{month}', name);
}

export interface ShareInput {
  /** Calendar day (`YYYY-MM-DD`) or the instant the game ended. */
  date: string | Date;
  /** Round or daily letter. */
  letter: string;
  /** Points per category, in category order. Never answers or nicknames (FR-075). */
  points: readonly number[];
  /** Total to show; defaults to the sum of `points` (pass the game total after a whole game). */
  total?: number;
}

/**
 * Spoiler-free share text, e.g. "Kubi 1 dec · Ö · 62 p 🟩🟩🟨⬜" (FR-075). The input
 * carries only numbers, a letter and a date, so answers and nicknames cannot leak.
 */
export function buildShareText(input: ShareInput, lang: LanguageInput): string {
  const total = input.total ?? input.points.reduce((sum, p) => sum + p, 0);
  const squares = input.points.map(shareSquare).join('');
  const head = `${SHARE_TITLE} ${formatShareDate(input.date, lang)} · ${input.letter} · ${total} p`;
  return squares.length > 0 ? `${head} ${squares}` : head;
}
