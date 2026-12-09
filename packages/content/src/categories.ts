import { RO_DEFAULT_CATEGORY_IDS, RO_DICTS, RO_ROWS } from './ro/categories';
import { SV_CATEGORIES } from './sv/categories';
import { deepFreeze, type ContentLang, type DictionaryType, type ContentLabel } from './types';

/** Category themes from PRD §10.2. */
export type ThemeId =
  'klassiker' | 'sverige' | 'mat' | 'kultur' | 'sport' | 'vardag' | 'natur' | 'kluriga' | 'skola';

export interface CategoryTheme {
  readonly id: ThemeId;
  readonly name: ContentLabel;
  /** `v2` themes are hidden from the MVP picker (Skola, PRD §10.2). */
  readonly phase: 'mvp' | 'v2';
}

/** A built-in library category. The `id` is stable and is what rooms store (docs/API.md). */
export interface Category {
  readonly id: string;
  readonly theme: ThemeId;
  readonly name: ContentLabel;
  /** Dictionary used for "✓ Känt ord", or null when answers are too open for a word list. */
  readonly dict: DictionaryType | null;
  /** False for categories unsuitable for children (e.g. alcohol); hidden in school mode. */
  readonly familySafe: boolean;
}

export const CATEGORY_THEMES: readonly CategoryTheme[] = Object.freeze(
  (
    [
      ['klassiker', 'Klassiker', 'Classics', 'mvp'],
      ['sverige', 'Sverige', 'Sweden', 'mvp'],
      ['mat', 'Mat & dryck', 'Food & drink', 'mvp'],
      ['kultur', 'Kultur', 'Culture', 'mvp'],
      ['sport', 'Sport', 'Sport', 'mvp'],
      ['vardag', 'Vardag', 'Everyday life', 'mvp'],
      ['natur', 'Natur', 'Nature', 'mvp'],
      ['kluriga', 'Kul & kluriga', 'Fun & tricky', 'mvp'],
      ['skola', 'Skola', 'School', 'v2'],
    ] as const
  ).map(([id, sv, en, phase]) => Object.freeze({ id, name: Object.freeze({ sv, en }), phase })),
);

/** The 8 classic categories a new Swedish room starts with (PRD §6.2). */
export const DEFAULT_CATEGORY_IDS: readonly string[] = Object.freeze([
  'klassiker.stad',
  'klassiker.land',
  'klassiker.flod-sjo',
  'klassiker.djur',
  'klassiker.vaxt',
  'klassiker.fornamn',
  'klassiker.yrke',
  'klassiker.sak',
]);

/** The Romanian library (BJ-290, BJ-355) in the order of the Swedish MVP themes. */
const RO_CATEGORIES: readonly Category[] = deepFreeze(
  (Object.keys(RO_ROWS) as (keyof typeof RO_ROWS)[]).flatMap((theme) =>
    RO_ROWS[theme].map(([slug, ro, en, familySafe = true]) => {
      const id = `${theme}.${slug}`;
      return { id, theme, name: { ro, en }, dict: RO_DICTS[id] ?? null, familySafe };
    }),
  ),
);

/** The default categories of a new room in `lang` (FR-162). */
export function defaultCategoryIds(lang: ContentLang): readonly string[] {
  return lang === 'ro' ? RO_DEFAULT_CATEGORY_IDS : DEFAULT_CATEGORY_IDS;
}

const LIBRARIES: Record<ContentLang, readonly Category[]> = {
  sv: SV_CATEGORIES,
  ro: RO_CATEGORIES,
};

export function getCategoryLibrary(lang: ContentLang): readonly Category[] {
  return LIBRARIES[lang];
}

const indexes = new Map<ContentLang, ReadonlyMap<string, Category>>();

export function getCategory(lang: ContentLang, id: string): Category | undefined {
  let index = indexes.get(lang);
  if (!index) {
    index = new Map(LIBRARIES[lang].map((c) => [c.id, c]));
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
  const { lang = 'sv', themes, familySafeOnly = false, includeV2 = false } = options;
  const v2 = new Set(CATEGORY_THEMES.filter((t) => t.phase === 'v2').map((t) => t.id));
  const pool = LIBRARIES[lang].filter(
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
