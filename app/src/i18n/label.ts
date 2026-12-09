import {
  RO_CATEGORY_THEMES,
  getRomanianCategoryLibrary,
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
 * The text of a content label (categories, avatars, seasons, packs) in the UI language. A label
 * without that language falls back to English; Romanian first tries the Romanian library name
 * with the same English name (BJ-351), so Swedish content still reads naturally in Romanian.
 */
export function labelText(label: ContentLabel, language: Language): string {
  const own = label[language];
  if (own !== undefined) return own;
  if (language === 'ro') return RO_BY_EN.get(key(label.en)) ?? label.en;
  return label.en;
}

/** BCP 47 locale for dates and numbers in the UI language. */
export function localeOf(language: Language): string {
  return language === 'sv' ? 'sv-SE' : language === 'ro' ? 'ro-RO' : 'en-GB';
}
