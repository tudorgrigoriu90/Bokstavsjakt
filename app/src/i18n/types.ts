import type { sv } from './sv';

/** A plural entry: `{ one, other }`. */
export interface Plural {
  one: string;
  other: string;
}

/** Same shape as T with every leaf widened to `string` (so translations type-check). */
export type Widen<T> = T extends string
  ? string
  : T extends Plural
    ? Plural
    : { -readonly [K in keyof T]: Widen<T[K]> };

/** The dictionary shape every language must implement exactly (keys from `sv`). */
export type Dictionary = Widen<typeof sv>;

type Join<P extends string, K extends string> = P extends '' ? K : `${P}.${K}`;

/** Dotted paths to string leaves. */
type StringPaths<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends string
    ? Join<P, K>
    : T[K] extends Plural
      ? never
      : StringPaths<T[K], Join<P, K>>;
}[keyof T & string];

/** Dotted paths to plural leaves. */
type PluralPaths<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends string
    ? never
    : T[K] extends Plural
      ? Join<P, K>
      : PluralPaths<T[K], Join<P, K>>;
}[keyof T & string];

export type TKey = StringPaths<typeof sv>;
export type PluralKey = PluralPaths<typeof sv>;

export type Params = Record<string, string | number>;
