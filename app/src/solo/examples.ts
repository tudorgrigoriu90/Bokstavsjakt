import { getDictionary, isDictionaryType, type ContentLang } from '@bokstavsjakt/content';
import { startsWithLetter } from '@bokstavsjakt/game-core';

/** How many example words a missed category gets. */
export const EXAMPLE_COUNT = 3;

const cache = new Map<string, string[]>();

/**
 * A word list's words for a letter, shortest first, written as a player would (capital first).
 * Entries are in comparison form; a country with display forms ships the original spelling of
 * entries whose accents were folded (BJ-425: "Βόλος", not "Βολοσ").
 */
export function dictWords(dict: string | null, letter: string, lang: ContentLang): string[] {
  if (dict === null || !isDictionaryType(dict)) return [];
  const key = `${lang}/${dict}/${letter}`;
  let words = cache.get(key);
  if (!words) {
    const bundle = getDictionary(lang, dict);
    words = bundle.entries
      .filter((w) => startsWithLetter(w, letter, lang))
      .map((w) => bundle.display?.[w] ?? w.charAt(0).toLocaleUpperCase(lang) + w.slice(1))
      .sort((a, b) => a.length - b.length || (a < b ? -1 : 1));
    cache.set(key, words);
  }
  return words;
}

/**
 * A few words a player could have written in a category they left empty or got wrong (BJ-485):
 * the shortest words of at least three letters, which are mostly the familiar ones.
 */
export function exampleWords(
  dict: string | null,
  letter: string,
  lang: ContentLang,
  count = EXAMPLE_COUNT,
): string[] {
  return dictWords(dict, letter, lang)
    .filter((w) => w.length >= 3)
    .slice(0, count);
}

/** The country's language in its own words, added to the search so results come in it. */
const SEARCH_LANGUAGE: Record<ContentLang, string> = {
  sv: 'svenska',
  ro: 'română',
  pl: 'polski',
  cs: 'čeština',
  el: 'ελληνικά',
  hu: 'magyar',
}; // i18n-ignore: language names in their own language, part of a search query

/** A Google search for the word in the game country's language, with SafeSearch on (OQ-252). */
export function searchUrl(word: string, lang: ContentLang): string {
  const q = encodeURIComponent(`${word} ${SEARCH_LANGUAGE[lang]}`);
  return `https://www.google.com/search?q=${q}&safe=active`;
}
