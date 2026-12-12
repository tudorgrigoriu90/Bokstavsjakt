import { getLanguage } from '@bokstavsjakt/game-core';
import { RO_DICTS, RO_ROWS, RO_THEME_NAMES } from './ro/categories';
import { CATEGORY_THEMES, type ThemeId } from './themes';
import { deepFreeze, type DictionaryType } from './types';

/** The 8 classic categories a new Romanian room starts with: the registry's list. */
export const RO_DEFAULT_CATEGORY_IDS: readonly string[] = getLanguage('ro').defaultCategories;

/** Romanian and English label. */
export interface RoLabel {
  readonly ro: string;
  readonly en: string;
}

export interface RomanianCategory {
  /** `<theme>.<slug>` */
  readonly id: string;
  readonly theme: ThemeId;
  readonly name: RoLabel;
  /** Romanian dictionary (BJ-355), or null for open categories. */
  readonly dict: DictionaryType | null;
  readonly familySafe: boolean;
}

export interface RomanianTheme {
  readonly id: ThemeId;
  readonly name: RoLabel;
}

type RoTheme = keyof typeof RO_ROWS;

/** The MVP themes with Romanian names, in picker order. */
export const RO_CATEGORY_THEMES: readonly RomanianTheme[] = deepFreeze(
  CATEGORY_THEMES.filter((t): t is typeof t & { id: RoTheme } => t.phase === 'mvp').map((t) => ({
    id: t.id,
    name: { ro: RO_THEME_NAMES[t.id], en: t.name.en },
  })),
);

const LIBRARY: readonly RomanianCategory[] = deepFreeze(
  RO_CATEGORY_THEMES.flatMap(({ id: theme }) =>
    RO_ROWS[theme as RoTheme].map(([slug, ro, en, familySafe = true]) => ({
      id: `${theme}.${slug}`,
      theme,
      name: { ro, en },
      dict: RO_DICTS[`${theme}.${slug}`] ?? null,
      familySafe,
    })),
  ),
);

/**
 * The Romanian category library with Romanian and English names (BJ-290). The same categories are
 * `getCategoryLibrary('ro')` (BJ-355); this view keeps `name.ro` non-optional for the app's
 * label lookup.
 */
export function getRomanianCategoryLibrary(): readonly RomanianCategory[] {
  return LIBRARY;
}

export function getRomanianCategory(id: string): RomanianCategory | undefined {
  return LIBRARY.find((c) => c.id === id);
}
