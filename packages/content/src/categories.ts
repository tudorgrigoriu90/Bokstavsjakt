import { SV_CATEGORIES } from './sv/categories';
import type { ContentLang, DictionaryType, Label } from './types';

/** Category themes from PRD §10.2. */
export type ThemeId =
  'klassiker' | 'sverige' | 'mat' | 'kultur' | 'sport' | 'vardag' | 'natur' | 'kluriga' | 'skola';

export interface CategoryTheme {
  readonly id: ThemeId;
  readonly name: Label;
  /** `v2` themes are hidden from the MVP picker (Skola, PRD §10.2). */
  readonly phase: 'mvp' | 'v2';
}

/** A built-in library category. The `id` is stable and is what rooms store (docs/API.md). */
export interface Category {
  readonly id: string;
  readonly theme: ThemeId;
  readonly name: Label;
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

/** The 8 classic categories a new room starts with (PRD §6.2). */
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

const LIBRARIES: Record<ContentLang, readonly Category[]> = { sv: SV_CATEGORIES };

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
