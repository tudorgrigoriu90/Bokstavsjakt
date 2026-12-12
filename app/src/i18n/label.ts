import {
  CONTENT_LANGS,
  countryThemes,
  getCategoryLibrary,
  type ContentLabel,
} from '@bokstavsjakt/content';
import { getLanguage } from '@bokstavsjakt/game-core';

import { COUNTRY_THEME } from '../countries';
import { languageMeta, type Language } from './languages';

const key = (text: string) => text.trim().toLowerCase();

/**
 * Per app language: English name → the name in that language, from the library and the themes
 * of every country that writes its content in it (BJ-290, BJ-358, BJ-425), so "City" reads
 * "Stad" in a Swedish UI and "Oraș" in a Romanian one whichever country's room it is in. The
 * country theme is left out: there the same English name means another country's things.
 */
const BY_EN: ReadonlyMap<string, ReadonlyMap<string, string>> = (() => {
  const maps = new Map<string, Map<string, string>>();
  for (const lang of CONTENT_LANGS) {
    const { uiLanguage } = getLanguage(lang);
    const names = maps.get(uiLanguage) ?? new Map<string, string>();
    maps.set(uiLanguage, names);
    const labels = [
      ...countryThemes(lang).filter((t) => t.id !== COUNTRY_THEME),
      ...getCategoryLibrary(lang).filter((c) => c.theme !== COUNTRY_THEME),
    ].map((entry) => entry.name);
    for (const label of labels) {
      const local = label[lang];
      if (local !== undefined) names.set(key(label.en), local);
    }
  }
  return maps;
})();

/**
 * The text of a content label (categories, avatars, seasons, packs) in the UI language. A label
 * without that language first tries another country's name with the same English name
 * (BJ-351, BJ-358), so one country's content reads naturally in another country's language;
 * otherwise it falls back to English.
 */
export function labelText(label: ContentLabel, language: Language): string {
  const own = label[language];
  if (own !== undefined) return own;
  return BY_EN.get(language)?.get(key(label.en)) ?? label.en;
}

/** BCP 47 locale for dates and numbers in the UI language. */
export function localeOf(language: Language): string {
  return languageMeta(language).locale;
}
