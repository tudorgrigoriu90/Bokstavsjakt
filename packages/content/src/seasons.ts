import { SV_SEASON_SOURCES } from './sv/seasons';
import { deepFreeze, type ContentLang, type DictionaryType, type ContentLabel } from './types';

export interface MonthDay {
  /** 1–12 */
  readonly month: number;
  readonly day: number;
}

/** Inclusive Europe/Stockholm calendar dates; `to` before `from` wraps over the new year. */
export interface SeasonWindow {
  readonly from: MonthDay;
  readonly to: MonthDay;
}

export interface SeasonalCategory {
  /** `<setId>.<slug>` */
  readonly id: string;
  readonly set: string;
  readonly name: ContentLabel;
  readonly dict: DictionaryType | null;
  readonly familySafe: boolean;
}

export interface SeasonalSet {
  readonly id: string;
  readonly name: ContentLabel;
  readonly description: ContentLabel;
  readonly window: SeasonWindow;
  /** Seasonal skin hint for the app (BJ-206 AC4): Melodifestivalen has no folk ornaments. */
  readonly folkOrnaments: boolean;
  readonly categories: readonly SeasonalCategory[];
}

const CATALOGUES: Record<ContentLang, readonly SeasonalSet[]> = {
  sv: deepFreeze(
    SV_SEASON_SOURCES.map((src) => ({
      id: src.id,
      name: { sv: src.name[0], en: src.name[1] },
      description: { sv: src.description[0], en: src.description[1] },
      window: {
        from: { month: src.from[0], day: src.from[1] },
        to: { month: src.to[0], day: src.to[1] },
      },
      folkOrnaments: src.folkOrnaments,
      categories: src.rows.map(([slug, sv, en, dict]) => ({
        id: `${src.id}.${slug}`,
        set: src.id,
        name: { sv, en },
        dict,
        familySafe: true,
      })),
    })),
  ),
  // Romanian seasons: BJ-357.
  ro: [],
};

export function getSeasonalSets(lang: ContentLang): readonly SeasonalSet[] {
  return CATALOGUES[lang];
}

export function getSeasonalSet(lang: ContentLang, id: string): SeasonalSet | undefined {
  return CATALOGUES[lang].find((s) => s.id === id);
}

/** Day of month (UTC) of the last Sunday of `month` (1–12). */
function lastSunday(year: number, month: number): number {
  const last = new Date(Date.UTC(year, month, 0));
  return last.getUTCDate() - last.getUTCDay();
}

/**
 * UTC offset of Europe/Stockholm in minutes: CET +60, CEST +120 from 01:00 UTC on the last Sunday
 * of March to 01:00 UTC on the last Sunday of October (EU rule). Computed by hand so the result is
 * the same on Hermes, Node and Postgres (`at time zone 'Europe/Stockholm'`) without ICU data.
 */
export function stockholmOffsetMinutes(date: Date): number {
  const t = date.getTime();
  const year = date.getUTCFullYear();
  const start = Date.UTC(year, 2, lastSunday(year, 3), 1);
  const end = Date.UTC(year, 9, lastSunday(year, 10), 1);
  return t >= start && t < end ? 120 : 60;
}

/** The Europe/Stockholm calendar date of an instant. */
export function stockholmDate(date: Date): { year: number; month: number; day: number } {
  const local = new Date(date.getTime() + stockholmOffsetMinutes(date) * 60_000);
  return {
    year: local.getUTCFullYear(),
    month: local.getUTCMonth() + 1,
    day: local.getUTCDate(),
  };
}

const ordinal = (md: MonthDay): number => md.month * 100 + md.day;

/** True when the Stockholm date of `date` lies inside the set's window (BJ-206 AC1). */
export function isSeasonActive(set: SeasonalSet, date: Date): boolean {
  const { month, day } = stockholmDate(date);
  const today = ordinal({ month, day });
  const from = ordinal(set.window.from);
  const to = ordinal(set.window.to);
  return from <= to ? today >= from && today <= to : today >= from || today <= to;
}

/**
 * Client mirror of `seasonal_available(set, now, uid)` (BJ-206 AC2): free in season, permanent
 * for Pro (FR-121). The server stays authoritative.
 */
export function isSeasonalAvailable(
  set: SeasonalSet,
  date: Date,
  entitlements: { readonly pro: boolean },
): boolean {
  return entitlements.pro || isSeasonActive(set, date);
}

export function activeSeasonalSets(lang: ContentLang, date: Date): readonly SeasonalSet[] {
  return CATALOGUES[lang].filter((s) => isSeasonActive(s, date));
}
