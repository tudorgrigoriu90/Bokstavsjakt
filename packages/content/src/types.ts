import type { ContentLang } from './countries';
import { DICTIONARY_TYPES } from './dictionaries.gen';

export type { ContentLang };

/**
 * A user-visible label in the app languages: Swedish and English always (FR-160), any other app
 * language by its code when the text exists.
 */
export type Label = { readonly sv: string; readonly en: string } & Readonly<
  Record<string, string | undefined>
>;

/**
 * The name of a market's content (categories, packs, seasons): English always, plus the
 * content's own language (Swedish content has `sv`, Romanian content `ro`; BJ-355). Read it with
 * `labelIn`.
 */
export type ContentLabel = { readonly en: string } & Readonly<Record<string, string | undefined>>;

/** The label in `lang`, else in English (e.g. a Swedish UI reading Romanian content). */
export function labelIn(label: ContentLabel, lang: string): string {
  return label[lang] ?? label.en;
}

/**
 * Dictionary types backing the "✓ Känt ord" badge, the daily challenge and solo practice
 * (PRD §10.1): every type some country has a bundle for (`dictionaries/<lang>/<type>.json`, built
 * by `pipeline/`). The list is generated from the bundles; the type ids are shared between
 * countries where the meaning is the same.
 */
export { DICTIONARY_TYPES };

export type DictionaryType = (typeof DICTIONARY_TYPES)[number];

export function isDictionaryType(value: string): value is DictionaryType {
  return (DICTIONARY_TYPES as readonly string[]).includes(value);
}

/** Deep-freezes plain data so shared content cannot be mutated by a consumer. */
export function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}
