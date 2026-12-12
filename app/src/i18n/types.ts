import type { sv } from './sv';

/** Same shape as T with every leaf widened to `string` (so translations type-check). */
export type Widen<T> = T extends string ? string : { -readonly [K in keyof T]: Widen<T[K]> };

/** The dictionary shape every language must implement exactly (keys from `sv`). */
export type Dictionary = Widen<typeof sv>;

type Join<P extends string, K extends string> = P extends '' ? K : `${P}.${K}`;

/** Dotted paths to string leaves. */
type Paths<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends string ? Join<P, K> : Paths<T[K], Join<P, K>>;
}[keyof T & string];

type AllPaths = Paths<typeof sv>;

/** Plural entries are written as `name_one` / `name_other` and read as `name` with `{ count }`. */
export type PluralKey = AllPaths extends infer P
  ? P extends `${infer Base}_one`
    ? Base
    : never
  : never;

export type TKey = Exclude<AllPaths, `${string}_one` | `${string}_other`>;

export type Params = Record<string, string | number>;

/**
 * What the app knows about an app language besides its texts (BJ-425). Every text file
 * `i18n/<code>.ts` exports one as `<code>Meta` next to its dictionary `<code>`; the generated
 * `languages.gen.ts` lists them and `languages.ts` is how the app reads them.
 */
export interface UiLanguageMeta {
  /** The language named in itself ("Svenska", "Română"), so it reads the same in every UI. */
  readonly name: string;
  /** BCP 47 locale for dates and numbers shown in this language, e.g. `sv-SE`. */
  readonly locale: string;
  /** A flag beside the name, for a player who reads none of the offered languages (BJ-362). */
  readonly flag: string;
  /** False keeps finished texts out of the language pickers (English, OQ-61). */
  readonly selectable: boolean;
  /** The legal pages in this language under the Pages site (`web/<page>.html`). */
  readonly pages: { readonly privacy: string; readonly terms: string };
}
