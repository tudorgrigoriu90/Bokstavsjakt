import { GameCoreError } from '../errors';
import roData from './ro.json';
import svData from './sv.json';

/**
 * Everything the rules need to know about a language (FR-161). A new language is a new JSON file
 * with this shape; no rule code changes.
 */
export interface LanguageDefinition {
  /** Primary language tag, e.g. `sv`. */
  readonly code: string;
  /** Locale for case mapping and date formatting, e.g. `sv-SE`. */
  readonly locale: string;
  /** IANA time zone of the market (daily challenge day, share card date). */
  readonly timeZone: string;
  /** Upper-case letters (one code point each, NFC) in collation order. */
  readonly alphabet: readonly string[];
  /** Letters the host's pool starts with; a non-empty subset of `alphabet`. */
  readonly defaultPool: readonly string[];
  /** Lower-case letters of the alphabet that carry diacritics and must never be folded. */
  readonly neverFold: readonly string[];
  /** Lower-case code point → replacement, applied after lower-casing (PRD §6.5 step 3). */
  readonly folding: Readonly<Record<string, string>>;
  /** Lower-case leading articles removed for comparison only (PRD §6.5 step 4). */
  readonly articles: readonly string[];
  /** Short month names January…December for dates such as the share card ("1 dec"). */
  readonly monthsShort: readonly string[];
}

/** Built-in languages. Add a code here together with its JSON file. */
export const LANGUAGE_CODES = ['sv', 'ro'] as const;
export type LanguageCode = (typeof LANGUAGE_CODES)[number];

/** A built-in language code or a definition loaded from data. */
export type LanguageInput = LanguageCode | LanguageDefinition;

function fail(reason: string): never {
  throw new Error(`Invalid language definition: ${reason}`);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requireString(obj: Record<string, unknown>, key: string): string {
  const value = obj[key];
  if (typeof value !== 'string' || value.length === 0) fail(`${key} must be a non-empty string`);
  return value;
}

function requireStringArray(obj: Record<string, unknown>, key: string): string[] {
  const value = obj[key];
  if (!Array.isArray(value)) fail(`${key} must be an array`);
  return value.map((item: unknown) => {
    if (typeof item !== 'string') fail(`${key} must contain strings`);
    return item;
  });
}

const isSingleCodePoint = (s: string): boolean => [...s].length === 1;

/** Validates untyped JSON and returns a frozen definition, or throws with the reason. */
export function parseLanguageDefinition(data: unknown): LanguageDefinition {
  if (!isRecord(data)) fail('expected an object');
  const code = requireString(data, 'code');
  const locale = requireString(data, 'locale');
  const timeZone = requireString(data, 'timeZone');

  const letters = requireStringArray(data, 'alphabet');
  if (letters.length === 0) fail('alphabet must not be empty');
  for (const letter of letters) {
    if (!isSingleCodePoint(letter) || letter.normalize('NFC') !== letter) {
      fail(`letter "${letter}" must be one NFC code point`);
    }
    if (letter.toLocaleUpperCase(locale) !== letter) fail(`letter "${letter}" must be upper-case`);
  }
  if (new Set(letters).size !== letters.length) fail('alphabet has duplicate letters');

  const pool = requireStringArray(data, 'defaultPool');
  if (pool.length === 0 || pool.some((l) => !letters.includes(l))) {
    fail('defaultPool must be a non-empty subset of the alphabet');
  }

  const lowerLetters = letters.map((l) => l.toLocaleLowerCase(locale));
  const neverFold = requireStringArray(data, 'neverFold');
  if (neverFold.some((l) => !lowerLetters.includes(l))) {
    fail('neverFold must list lower-cased alphabet letters');
  }

  const rawFolding = data['folding'];
  if (!isRecord(rawFolding)) fail('folding must be an object');
  const folding: Record<string, string> = {};
  for (const [from, to] of Object.entries(rawFolding)) {
    if (!isSingleCodePoint(from)) fail(`folding key "${from}" must be one code point`);
    if (typeof to !== 'string') fail(`folding value for "${from}" must be a string`);
    if (lowerLetters.includes(from)) fail(`alphabet letter "${from}" must not be folded`);
    folding[from] = to;
  }

  const articles = requireStringArray(data, 'articles');
  for (const article of articles) {
    if (
      article.length === 0 ||
      /\s/u.test(article) ||
      article.toLocaleLowerCase(locale) !== article
    ) {
      fail(`article "${article}" must be one lower-case word`);
    }
  }

  const monthsShort = requireStringArray(data, 'monthsShort');
  if (monthsShort.length !== 12 || monthsShort.some((m) => m.length === 0)) {
    fail('monthsShort must list 12 non-empty names');
  }

  return Object.freeze({
    code,
    locale,
    timeZone,
    alphabet: Object.freeze(letters),
    defaultPool: Object.freeze(pool),
    neverFold: Object.freeze(neverFold),
    folding: Object.freeze(folding),
    articles: Object.freeze(articles),
    monthsShort: Object.freeze(monthsShort),
  });
}

const BUILT_IN: Readonly<Record<LanguageCode, LanguageDefinition>> = {
  sv: parseLanguageDefinition(svData),
  ro: parseLanguageDefinition(roData),
};

/** Returns a built-in language definition. */
export function getLanguage(code: LanguageCode): LanguageDefinition {
  const def = (BUILT_IN as Partial<Record<string, LanguageDefinition>>)[code];
  if (def === undefined) throw new GameCoreError('invalid_settings', 'language');
  return def;
}

/** Resolves a code or passes a definition through. */
export function resolveLanguage(lang: LanguageInput): LanguageDefinition {
  return typeof lang === 'string' ? getLanguage(lang) : lang;
}
