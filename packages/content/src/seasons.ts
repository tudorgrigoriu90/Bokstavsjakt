import { RO_SEASON_SOURCES } from './ro/seasons';
import { SV_SEASON_SOURCES, type SeasonSource } from './sv/seasons';
import { deepFreeze, type ContentLang, type DictionaryType, type ContentLabel } from './types';

export interface MonthDay {
  /** 1–12 */
  readonly month: number;
  readonly day: number;
}

/** Inclusive local calendar dates of the set's country; `to` before `from` wraps over the new year. */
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
  /** The country (game language) whose calendar and catalogue the set belongs to (BJ-357). */
  readonly lang: ContentLang;
  readonly name: ContentLabel;
  readonly description: ContentLabel;
  readonly window: SeasonWindow;
  /** Seasonal skin hint for the app (BJ-206 AC4): Melodifestivalen has no folk ornaments. */
  readonly folkOrnaments: boolean;
  readonly categories: readonly SeasonalCategory[];
}

function buildSets(lang: ContentLang, sources: readonly SeasonSource[]): readonly SeasonalSet[] {
  return deepFreeze(
    sources.map((src) => ({
      id: src.id,
      lang,
      name: { [lang]: src.name[0], en: src.name[1] },
      description: { [lang]: src.description[0], en: src.description[1] },
      window: {
        from: { month: src.from[0], day: src.from[1] },
        to: { month: src.to[0], day: src.to[1] },
      },
      folkOrnaments: src.folkOrnaments,
      categories: src.rows.map(([slug, local, en, dict]) => ({
        id: `${src.id}.${slug}`,
        set: src.id,
        name: { [lang]: local, en },
        dict,
        familySafe: true,
      })),
    })),
  );
}

const CATALOGUES: Record<ContentLang, readonly SeasonalSet[]> = {
  sv: buildSets('sv', SV_SEASON_SOURCES),
  ro: buildSets('ro', RO_SEASON_SOURCES),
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

/**
 * UTC offset in minutes of a country's time zone: Europe/Bucharest (EET/EEST) is always one hour
 * ahead of Europe/Stockholm, since both switch at the same EU instants.
 */
function offsetMinutes(date: Date, lang: ContentLang): number {
  return stockholmOffsetMinutes(date) + (lang === 'ro' ? 60 : 0);
}

/** The calendar date of an instant in the country of `lang` (sv Stockholm, ro Bucharest). */
export function localDate(
  date: Date,
  lang: ContentLang,
): { year: number; month: number; day: number } {
  const local = new Date(date.getTime() + offsetMinutes(date, lang) * 60_000);
  return {
    year: local.getUTCFullYear(),
    month: local.getUTCMonth() + 1,
    day: local.getUTCDate(),
  };
}

/** The Europe/Stockholm calendar date of an instant. */
export function stockholmDate(date: Date): { year: number; month: number; day: number } {
  return localDate(date, 'sv');
}

const ordinal = (md: MonthDay): number => md.month * 100 + md.day;

/** True when the local date of `date` in the set's country lies inside its window (BJ-206 AC1). */
export function isSeasonActive(set: SeasonalSet, date: Date): boolean {
  const { month, day } = localDate(date, set.lang);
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
