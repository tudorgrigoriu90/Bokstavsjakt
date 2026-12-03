import { CATEGORY_THEMES, type ThemeId } from './categories';
import { RO_ROWS, RO_THEME_NAMES } from './ro/categories';
import { deepFreeze } from './types';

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
  /** No Romanian dictionaries yet (OQ-46). */
  readonly dict: null;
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
      dict: null,
      familySafe,
    })),
  ),
);

/** The 8 classic categories a new Romanian room starts with (mirrors PRD §6.2). */
export const RO_DEFAULT_CATEGORY_IDS: readonly string[] = Object.freeze([
  'klassiker.oras',
  'klassiker.tara',
  'klassiker.rau-lac',
  'klassiker.animal',
  'klassiker.planta',
  'klassiker.prenume',
  'klassiker.meserie',
  'klassiker.obiect',
]);

/**
 * The Romanian category library (BJ-290). Kept beside the Swedish `getCategoryLibrary` rather
 * than widening `ContentLang`, because packs, seasons and dictionaries are Swedish-only for now
 * and rooms stay `sv` until the Romanian launch (OQ-38, OQ-46).
 */
export function getRomanianCategoryLibrary(): readonly RomanianCategory[] {
  return LIBRARY;
}

export function getRomanianCategory(id: string): RomanianCategory | undefined {
  return LIBRARY.find((c) => c.id === id);
}
