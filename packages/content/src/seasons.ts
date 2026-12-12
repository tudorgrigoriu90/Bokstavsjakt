import { DEFAULT_LANGUAGE, localDate, utcOffsetMinutes } from '@bokstavsjakt/game-core';
import { perCountry, type ContentLang } from './countries';
import type { SeasonSource } from './sv/seasons';
import { deepFreeze, labelIn, type DictionaryType, type ContentLabel } from './types';

export { localDate };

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

/**
 * The name of a seasonal set in a UI language (BJ-459). A set is a holiday of its country, so a UI
 * language the set has no name in shows the country's own name ("Wigilia", "Vánoce") instead of
 * the English one; an English UI reads English.
 */
export function seasonName(set: Pick<SeasonalSet, 'lang' | 'name'>, uiLanguage: string): string {
  // Every set has a name in its country's language (buildSets).
  return labelIn(
    set.name,
    set.name[uiLanguage] === undefined && uiLanguage !== 'en' ? set.lang : uiLanguage,
  );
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

const CATALOGUES = perCountry((lang, content) => buildSets(lang, content.seasons));

export function getSeasonalSets(lang: ContentLang): readonly SeasonalSet[] {
  return CATALOGUES[lang];
}

export function getSeasonalSet(lang: ContentLang, id: string): SeasonalSet | undefined {
  return CATALOGUES[lang].find((s) => s.id === id);
}

/**
 * UTC offset of Europe/Stockholm in minutes: CET +60, CEST +120 (EU rule). Kept for the Swedish
 * callers; the rule itself is `utcOffsetMinutes` in game-core, per country of the registry.
 */
export function stockholmOffsetMinutes(date: Date): number {
  return utcOffsetMinutes(date, DEFAULT_LANGUAGE);
}

/** The Europe/Stockholm calendar date of an instant. */
export function stockholmDate(date: Date): { year: number; month: number; day: number } {
  return localDate(date, DEFAULT_LANGUAGE);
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
