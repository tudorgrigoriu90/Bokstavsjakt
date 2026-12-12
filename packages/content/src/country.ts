import type { LicenceDefinition } from './licences';
import type { CategoryTheme, ThemeId } from './themes';
import type { ClubDropSource } from './sv/club';
import type { PackSource } from './sv/packs';
import type { SchoolPackSource } from './sv/school';
import type { SeasonSource } from './sv/seasons';
import { deepFreeze, type ContentLabel, type DictionaryType } from './types';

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

/**
 * Everything a country ships as content (BJ-425): one object per country, exported as `content`
 * from `src/<code>/index.ts`. `countries.gen.ts` lists them; no other file names a country.
 * Dictionaries are not here: they are the bundles in `dictionaries/<code>/` (`dictionaries.gen.ts`).
 */
export interface CountryContent {
  /** The category library in picker order. */
  readonly categories: readonly Category[];
  /** Theme names in the country's language; a missing theme reads in English. */
  readonly themeNames: Readonly<Partial<Record<ThemeId, string>>>;
  readonly seasons: readonly SeasonSource[];
  /** Paid packs; empty for a country that launches without any (OQ-70). */
  readonly packs: readonly PackSource[];
  readonly clubDrops: readonly ClubDropSource[];
  readonly schoolPacks: readonly SchoolPackSource[];
  /** The licence entry of the authored library (docs/LICENSES.md). */
  readonly library: { readonly title: string; readonly retrieved: string };
  /**
   * Licences only this country's data needs (a statistics office's terms, …). Their ids are then
   * valid in bundle and seed metadata everywhere; the shared list in `licences.ts` is not edited.
   */
  readonly licences?: readonly LicenceDefinition[];
}

/** [slug, name in the country's language, English name, family-safe (default true)] */
export type LibraryRow = readonly [string, string, string, boolean?];

/**
 * A library from rows per theme, in the order of `themes`: ids are `<theme>.<slug>`, names carry
 * the country's language and English, and `dicts` maps an id to its dictionary type.
 */
export function libraryFromRows(
  lang: string,
  themes: readonly Pick<CategoryTheme, 'id'>[],
  rows: Readonly<Partial<Record<ThemeId, readonly LibraryRow[]>>>,
  dicts: Readonly<Record<string, DictionaryType>>,
): readonly Category[] {
  return deepFreeze(
    themes.flatMap(({ id: theme }) =>
      (rows[theme] ?? []).map(([slug, local, en, familySafe = true]) => {
        const id = `${theme}.${slug}`;
        const name: ContentLabel = { [lang]: local, en };
        return { id, theme, name, dict: dicts[id] ?? null, familySafe };
      }),
    ),
  );
}
