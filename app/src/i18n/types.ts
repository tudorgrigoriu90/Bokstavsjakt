import type { sv } from './sv';

/** Same shape as T with every leaf widened to `string` (so translations type-check). */
export type Widen<T> = T extends string ? string : { -readonly [K in keyof T]: Widen<T[K]> };

/** The dictionary shape every language must implement exactly (keys from `sv`). */
export type Dictionary = Widen<typeof sv>;

/**
 * A dictionary that may lag behind `sv` (missing keys fall back at runtime) but never has keys
 * `sv` lacks. Used by languages that are not selectable yet (Romanian, OQ-38).
 */
export type PartialDictionary = DeepPartial<Dictionary>;
type DeepPartial<T> = { [K in keyof T]?: T[K] extends string ? string : DeepPartial<T[K]> };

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
