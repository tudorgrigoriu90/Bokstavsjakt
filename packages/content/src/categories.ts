import { DEFAULT_LANGUAGE, getLanguage } from '@bokstavsjakt/game-core';
import { countryContent, type ContentLang } from './countries';
import { CONTENT_LANGS } from './countries.gen';
import type { Category } from './country';
import { CATEGORY_THEMES, type CategoryTheme, type ThemeId } from './themes';
import type { ContentLabel } from './types';

export { CATEGORY_THEMES };
export type { Category, CategoryTheme, ThemeId };

/** The categories a new room of the default country starts with (PRD §6.2): the registry's list. */
export const DEFAULT_CATEGORY_IDS: readonly string[] =
  getLanguage(DEFAULT_LANGUAGE).defaultCategories;

/** The default categories of a new room in `lang` (FR-162): the registry's list. */
export function defaultCategoryIds(lang: ContentLang): readonly string[] {
  return getLanguage(lang).defaultCategories;
}

export function getCategoryLibrary(lang: ContentLang): readonly Category[] {
  return countryContent(lang).categories;
}

/**
 * The themes with their names in the country's language and English (a theme the country has
 * not named reads in English). `phase` is the theme's, not the country's.
 */
export function countryThemes(lang: ContentLang): readonly CategoryTheme[] {
  const names = countryContent(lang).themeNames;
  return CATEGORY_THEMES.map((t) => {
    const local = names[t.id];
    const name: ContentLabel =
      local === undefined ? { en: t.name.en } : { en: t.name.en, [lang]: local };
    return { ...t, name };
  });
}

const indexes = new Map<ContentLang, ReadonlyMap<string, Category>>();

export function getCategory(lang: ContentLang, id: string): Category | undefined {
  let index = indexes.get(lang);
  if (!index) {
    index = new Map(getCategoryLibrary(lang).map((c) => [c.id, c]));
    indexes.set(lang, index);
  }
  return index.get(id);
}

export interface RandomCategoryOptions {
  readonly lang?: ContentLang;
  /** Restrict to these themes (default: all). */
  readonly themes?: readonly ThemeId[];
  readonly familySafeOnly?: boolean;
  /** Include v2 themes such as Skola (default false). */
  readonly includeV2?: boolean;
}

/**
 * "Slumpa" (FR-060): picks `n` distinct categories uniformly with a partial Fisher–Yates shuffle.
 * `rng` returns floats in [0, 1) (e.g. `Math.random`, or a seeded PRNG in tests).
 */
export function randomCategories(
  n: number,
  rng: () => number,
  options: RandomCategoryOptions = {},
): Category[] {
  // The default country always has content (it is the first of CONTENT_LANGS).
  const { lang = CONTENT_LANGS[0], themes, familySafeOnly = false, includeV2 = false } = options;
  const v2 = new Set(CATEGORY_THEMES.filter((t) => t.phase === 'v2').map((t) => t.id));
  const pool = getCategoryLibrary(lang).filter(
    (c) =>
      (includeV2 || !v2.has(c.theme)) &&
      (!themes || themes.includes(c.theme)) &&
      (!familySafeOnly || c.familySafe),
  );
  if (!Number.isInteger(n) || n < 0 || n > pool.length) {
    throw new RangeError(`n must be an integer in [0, ${pool.length}], got ${n}`);
  }
  for (let i = 0; i < n; i++) {
    const r = rng();
    if (!(r >= 0 && r < 1)) throw new RangeError(`rng must return a number in [0, 1), got ${r}`);
    const j = i + Math.floor(r * (pool.length - i));
    const tmp = pool[i] as Category;
    pool[i] = pool[j] as Category;
    pool[j] = tmp;
  }
  return pool.slice(0, n);
}
