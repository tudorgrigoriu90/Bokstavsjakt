import { GameCoreError } from '../errors';
import { LANGUAGE_CODES, LANGUAGE_DATA } from './registry.gen';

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
  /**
   * UTC offset of `timeZone` in standard time, in minutes (CET 60, EET 120; 0 when the data has
   * none). Summer time follows the EU rule; see `utcOffsetMinutes()` in `../time.ts`.
   */
  readonly utcOffsetMinutes: number;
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
  /**
   * How a short date is written: `{day}` and `{month}` (from `monthsShort`), e.g. `{day} {month}`
   * ("11 dec") or `{day}. {month}` ("11. pro"). Default `{day} {month}`.
   */
  readonly dateFormat: string;
  /**
   * The first-letter rule for an answer that starts with an article (PRD §6.4): `either` (BJ-386,
   * the default) accepts the letter of the article or of the next word ("The Who" for T and W);
   * `next` judges such an answer by the next word only.
   */
  readonly firstLetterArticle: FirstLetterArticle;
}

/** See `LanguageDefinition.firstLetterArticle`. */
export type FirstLetterArticle = 'either' | 'next';

const FIRST_LETTER_ARTICLE: readonly FirstLetterArticle[] = ['either', 'next'];

/** A Play listing: its locale in the Play Console and what `check-docs` expects in the file. */
export interface CountryStore {
  /** Play Console locale of the listing, e.g. `sv-SE`. */
  readonly playLocale: string;
  /** The `## ` headings of `docs/store/listing-<code>.md`: title, short and full description. */
  readonly headings: { readonly title: string; readonly short: string; readonly full: string };
  /** Phrases the full description must contain (lower-case), e.g. "inga reklamavbrott". */
  readonly phrases: readonly string[];
}

/** The country's legal pages under `web/` (file names). */
export interface CountryWeb {
  readonly privacy: string;
  readonly terms: string;
}

/**
 * One row of the country registry (BJ-425): the rules of a language plus what the app, the
 * server, the pipeline and the checks need to know about the country. The row is the file
 * `src/languages/<code>.json`; the server holds the same row in `public.languages`
 * (`bj.register_language`). Adding a country is adding files, see docs/runbooks/add-a-country.md.
 */
export interface CountryDefinition extends LanguageDefinition {
  /** Position in lists (country switch, pickers); unique per country. */
  readonly order: number;
  /** Listed in the app by default; remote config `flags["country.<code>"]` overrides it. */
  readonly enabled: boolean;
  readonly flag: string;
  /** The country's name in its own language ("Sverige"). */
  readonly name: string;
  readonly nameEn: string;
  /** The country's name in other app languages, by language code ("ro": "Suedia"). */
  readonly names: Readonly<Record<string, string>>;
  /** The app language of the country; it may not exist as app text yet. */
  readonly uiLanguage: string;
  /** Folds shown to players as "diacritics are optional": `[typed, counts as]` pairs. */
  readonly diacriticsHint: readonly (readonly [string, string])[];
  /** Languages whose profanity lists apply to text of this country. */
  readonly profanityLists: readonly string[];
  /** Library category ids of a new room; empty until the country has a library. */
  readonly defaultCategories: readonly string[];
  /** `null` until the country has a store listing; required when `enabled`. */
  readonly store: CountryStore | null;
  /** `null` until the country has legal pages; required when `enabled`. */
  readonly web: CountryWeb | null;
}

export { LANGUAGE_CODES };
/** A country in the registry. The list is generated from the registry files. */
export type LanguageCode = (typeof LANGUAGE_CODES)[number];

/** Wire format of a country or app-language code (docs/API.md `Lang`). */
export const LANGUAGE_CODE_PATTERN = /^[a-z]{2}$/u;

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
  const utcOffsetMinutes = data['utcOffsetMinutes'] ?? 0;
  if (
    typeof utcOffsetMinutes !== 'number' ||
    !Number.isInteger(utcOffsetMinutes) ||
    Math.abs(utcOffsetMinutes) > 14 * 60 ||
    utcOffsetMinutes % 15 !== 0
  ) {
    fail('utcOffsetMinutes must be a multiple of 15 within ±14 hours');
  }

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

  const dateFormat = data['dateFormat'] ?? '{day} {month}';
  if (
    typeof dateFormat !== 'string' ||
    !dateFormat.includes('{day}') ||
    !dateFormat.includes('{month}')
  ) {
    fail('dateFormat must contain {day} and {month}');
  }

  const firstLetterArticle = data['firstLetterArticle'] ?? 'either';
  if (!FIRST_LETTER_ARTICLE.includes(firstLetterArticle as FirstLetterArticle)) {
    fail(`firstLetterArticle must be one of ${FIRST_LETTER_ARTICLE.join(', ')}`);
  }

  return Object.freeze({
    code,
    locale,
    timeZone,
    utcOffsetMinutes,
    alphabet: Object.freeze(letters),
    defaultPool: Object.freeze(pool),
    neverFold: Object.freeze(neverFold),
    folding: Object.freeze(folding),
    articles: Object.freeze(articles),
    monthsShort: Object.freeze(monthsShort),
    dateFormat,
    firstLetterArticle: firstLetterArticle as FirstLetterArticle,
  });
}

function requireBoolean(obj: Record<string, unknown>, key: string): boolean {
  const value = obj[key];
  if (typeof value !== 'boolean') fail(`${key} must be true or false`);
  return value;
}

function requireInteger(obj: Record<string, unknown>, key: string): number {
  const value = obj[key];
  if (typeof value !== 'number' || !Number.isInteger(value)) fail(`${key} must be an integer`);
  return value;
}

function requireCodes(obj: Record<string, unknown>, key: string): string[] {
  const codes = requireStringArray(obj, key);
  if (codes.some((c) => !LANGUAGE_CODE_PATTERN.test(c))) fail(`${key} must list two-letter codes`);
  return codes;
}

function parseStore(value: unknown): CountryStore | null {
  if (value === null) return null;
  if (!isRecord(value)) fail('store must be an object or null');
  const headings = value['headings'];
  if (!isRecord(headings)) fail('store.headings must be an object');
  return Object.freeze({
    playLocale: requireString(value, 'playLocale'),
    headings: Object.freeze({
      title: requireString(headings, 'title'),
      short: requireString(headings, 'short'),
      full: requireString(headings, 'full'),
    }),
    phrases: Object.freeze(requireStringArray(value, 'phrases')),
  });
}

function parseWeb(value: unknown): CountryWeb | null {
  if (value === null) return null;
  if (!isRecord(value)) fail('web must be an object or null');
  const page = (key: string): string => {
    const file = requireString(value, key);
    if (!/^[a-z0-9-]+\.html$/u.test(file)) fail(`web.${key} must be a file name like "x.html"`);
    return file;
  };
  return Object.freeze({ privacy: page('privacy'), terms: page('terms') });
}

/**
 * Validates a registry file (`src/languages/<code>.json`) and returns a frozen row, or throws
 * with the reason. Everything `parseLanguageDefinition` checks, plus the country fields.
 */
export function parseCountryDefinition(data: unknown): CountryDefinition {
  const language = parseLanguageDefinition(data);
  // `parseLanguageDefinition` has already rejected anything but an object.
  const row = data as Record<string, unknown>;
  if (!LANGUAGE_CODE_PATTERN.test(language.code)) fail('code must be two lower-case letters');
  const order = requireInteger(row, 'order');
  if (order < 1) fail('order must be 1 or more');
  const enabled = requireBoolean(row, 'enabled');
  const uiLanguage = requireString(row, 'uiLanguage');
  if (!LANGUAGE_CODE_PATTERN.test(uiLanguage)) fail('uiLanguage must be two lower-case letters');
  if (row['utcOffsetMinutes'] === undefined) fail('utcOffsetMinutes is required');

  const rawNames = row['names'];
  if (!isRecord(rawNames)) fail('names must be an object');
  const names: Record<string, string> = {};
  for (const [lang, name] of Object.entries(rawNames)) {
    if (!LANGUAGE_CODE_PATTERN.test(lang) || typeof name !== 'string' || name.length === 0) {
      fail(`names.${lang} must be a non-empty name under a two-letter code`);
    }
    names[lang] = name;
  }

  const rawHint = row['diacriticsHint'];
  if (!Array.isArray(rawHint)) fail('diacriticsHint must be an array');
  const diacriticsHint = rawHint.map((pair: unknown) => {
    const [from, to] = Array.isArray(pair) ? (pair as unknown[]) : [];
    if (typeof from !== 'string' || typeof to !== 'string' || language.folding[from] !== to) {
      fail('diacriticsHint must list [from, to] pairs of the folding table');
    }
    return Object.freeze([from, to] as const);
  });

  const store = parseStore(row['store']);
  const web = parseWeb(row['web']);
  if (enabled && (store === null || web === null)) {
    fail('an enabled country needs store and web');
  }

  return Object.freeze({
    ...language,
    order,
    enabled,
    flag: requireString(row, 'flag'),
    name: requireString(row, 'name'),
    nameEn: requireString(row, 'nameEn'),
    names: Object.freeze(names),
    uiLanguage,
    diacriticsHint: Object.freeze(diacriticsHint),
    profanityLists: Object.freeze(requireCodes(row, 'profanityLists')),
    defaultCategories: Object.freeze(requireStringArray(row, 'defaultCategories')),
    store,
    web,
  });
}

/** The registry: every country in `LANGUAGE_CODES` order. */
export const COUNTRIES: readonly CountryDefinition[] = Object.freeze(
  LANGUAGE_CODES.map((code) => parseCountryDefinition(LANGUAGE_DATA[code])),
);

const BY_CODE: ReadonlyMap<string, CountryDefinition> = new Map(COUNTRIES.map((c) => [c.code, c]));

/** The first country of the registry: what a player gets before choosing one. */
export const DEFAULT_LANGUAGE: LanguageCode = LANGUAGE_CODES[0];

/**
 * True for a country this build knows. A code from the server or from storage may be newer than
 * the app (docs/API.md `Lang`): check it here before using it as a `LanguageCode`.
 */
export function isLanguageCode(value: unknown): value is LanguageCode {
  return typeof value === 'string' && BY_CODE.has(value);
}

/** Returns a country of the registry. */
export function getLanguage(code: LanguageCode): CountryDefinition {
  const def = BY_CODE.get(code);
  if (def === undefined) throw new GameCoreError('invalid_settings', 'language');
  return def;
}

/** Resolves a code or passes a definition through. */
export function resolveLanguage(lang: LanguageInput): LanguageDefinition {
  return typeof lang === 'string' ? getLanguage(lang) : lang;
}
