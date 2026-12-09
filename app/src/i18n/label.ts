import {
  CATEGORY_THEMES,
  RO_CATEGORY_THEMES,
  getCategoryLibrary,
  getRomanianCategoryLibrary,
  labelIn,
  type ContentLabel,
} from '@bokstavsjakt/content';

import type { Language } from '../stores/settings';

const key = (text: string) => text.trim().toLowerCase();

/**
 * English name → Romanian name, from the Romanian category library (BJ-290) and its themes. The
 * `sverige` theme is left out: in Romanian content it holds "România", not Sweden.
 */
const RO_BY_EN: ReadonlyMap<string, string> = new Map([
  ...RO_CATEGORY_THEMES.filter((t) => t.id !== 'sverige').map(
    (t) => [key(t.name.en), t.name.ro] as const,
  ),
  ...getRomanianCategoryLibrary()
    .filter((c) => c.theme !== 'sverige')
    .map((c) => [key(c.name.en), c.name.ro] as const),
]);

/**
 * English name → Swedish name, from the Swedish library and its themes, so Romanian content reads
 * naturally in a Swedish UI (BJ-358): "City" is "Stad" whichever country's room it is in.
 */
const SV_BY_EN: ReadonlyMap<string, string> = new Map([
  ...CATEGORY_THEMES.filter((t) => t.id !== 'sverige').map(
    (t) => [key(t.name.en), labelIn(t.name, 'sv')] as const,
  ),
  ...getCategoryLibrary('sv')
    .filter((c) => c.theme !== 'sverige')
    .map((c) => [key(c.name.en), labelIn(c.name, 'sv')] as const),
]);

const BY_EN: Partial<Record<Language, ReadonlyMap<string, string>>> = {
  sv: SV_BY_EN,
  ro: RO_BY_EN,
};

/**
 * The text of a content label (categories, avatars, seasons, packs) in the UI language. A label
 * without that language first tries the other library's name with the same English name
 * (BJ-351, BJ-358), so Swedish content reads naturally in Romanian and Romanian content in
 * Swedish; otherwise it falls back to English.
 */
export function labelText(label: ContentLabel, language: Language): string {
  const own = label[language];
  if (own !== undefined) return own;
  return BY_EN[language]?.get(key(label.en)) ?? label.en;
}

/** BCP 47 locale for dates and numbers in the UI language. */
export function localeOf(language: Language): string {
  return language === 'sv' ? 'sv-SE' : language === 'ro' ? 'ro-RO' : 'en-GB';
}
