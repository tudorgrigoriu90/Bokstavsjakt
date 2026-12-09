import { RO_CATEGORY_THEMES, getRomanianCategoryLibrary, type Label } from '@bokstavsjakt/content';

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
 * The text of a content label (`{ sv, en }`: categories, avatars, seasons, packs) in the UI
 * language. Content has no Romanian labels yet (OQ-46), so Romanian uses the Romanian library
 * name when one has the same English name, and English otherwise (BJ-351).
 */
export function labelText(label: Label, language: Language): string {
  if (language !== 'ro') return label[language];
  return RO_BY_EN.get(key(label.en)) ?? label.en;
}

/** BCP 47 locale for dates and numbers in the UI language. */
export function localeOf(language: Language): string {
  return language === 'sv' ? 'sv-SE' : language === 'ro' ? 'ro-RO' : 'en-GB';
}
