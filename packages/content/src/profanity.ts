import { DEFAULT_LANGUAGE, getLanguage, normalize } from '@bokstavsjakt/game-core';
import type { ContentLang } from './countries';
import { validateBundleMeta, type BundleMeta } from './licences';
import { PROFANITY_LIST_DATA, PROFANITY_LIST_LANGS } from './profanity-lists.gen';

/**
 * Profanity filter (FR-090, CNT-5, BJ-230). Term lists are data (`profanity/{sv,en}.json`); this
 * matcher and the SQL port (`bj.is_profane`, `bj.mask_profanity`) share
 * `test-vectors/profanity.json`, whose description is the normative algorithm.
 */

/** `word`: whole token · `prefix`: token starts with the term · `substring`: anywhere. */
export type ProfanityMode = 'word' | 'prefix' | 'substring';
/** A language with a profanity list file (`profanity/<lang>.json`); the list is generated. */
export type ProfanityListLang = (typeof PROFANITY_LIST_LANGS)[number];

export interface ProfanityTerm {
  readonly term: string;
  readonly mode: ProfanityMode;
}

export interface ProfanityList {
  readonly lang: ProfanityListLang;
  readonly meta: BundleMeta;
  readonly terms: readonly ProfanityTerm[];
  /** Words (e.g. place names such as Fittja) that are never flagged. */
  readonly allow: readonly string[];
}

const hasList = (lang: unknown): lang is ProfanityListLang =>
  (PROFANITY_LIST_LANGS as readonly unknown[]).includes(lang);

const MODES: readonly ProfanityMode[] = ['word', 'prefix', 'substring'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Validates a parsed list file. Throws with the reason on malformed data. */
export function parseProfanityList(data: unknown): ProfanityList {
  if (!isRecord(data)) throw new Error('profanity list: expected an object');
  const { lang, meta, terms, allow } = data;
  if (!hasList(lang)) {
    throw new Error(`profanity list: lang must be one of ${PROFANITY_LIST_LANGS.join(', ')}`);
  }
  if (!Array.isArray(terms) || !Array.isArray(allow)) {
    throw new Error(`profanity list ${lang}: terms and allow must be arrays`);
  }
  const parsedTerms = terms.map((t: unknown): ProfanityTerm => {
    if (!isRecord(t) || typeof t.term !== 'string' || !MODES.includes(t.mode as ProfanityMode)) {
      throw new Error(`profanity list ${lang}: invalid term ${JSON.stringify(t)}`);
    }
    if (skeletons(t.term)[0] !== t.term) {
      throw new Error(`profanity list ${lang}: term "${t.term}" is not in skeleton form`);
    }
    return { term: t.term, mode: t.mode as ProfanityMode };
  });
  const parsedAllow = allow.map((w: unknown) => {
    if (typeof w !== 'string' || w === '') {
      throw new Error(`profanity list ${lang}: invalid allow entry`);
    }
    return w;
  });
  const parsedMeta = validateBundleMeta(meta, `profanity/${lang}`);
  if (parsedMeta.count !== parsedTerms.length) {
    throw new Error(`profanity list ${lang}: meta.count must equal the number of terms`);
  }
  return {
    lang: lang as ProfanityListLang,
    meta: parsedMeta,
    terms: parsedTerms,
    allow: parsedAllow,
  };
}

const LEET: Readonly<Record<string, string>> = {
  '0': 'o',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
  '@': 'a',
  $: 's',
};
const NON_LETTER = /\P{L}/gu;

/**
 * Comparison skeletons of one token: leetspeak mapped, normalised like answers (game-core, the
 * rules of the default country, the first of the registry; the SQL `bj.profanity_skeletons` uses
 * the same) and stripped of everything that is not a letter. `1` is ambiguous (i or l), so
 * a token containing it yields a second variant.
 */
export function skeletons(token: string): string[] {
  const variants = token.includes('1') ? ['i', 'l'] : ['i'];
  return variants.map((one) => {
    let mapped = '';
    for (const ch of token) mapped += ch === '1' ? one : (LEET[ch] ?? ch);
    return normalize(mapped, DEFAULT_LANGUAGE).replace(NON_LETTER, '');
  });
}

/** A letter run of length n becomes `x+` (n = 1) or `x{n,}`, so "fuuuck" matches "fuck". */
export function termPattern(term: string, mode: ProfanityMode): string {
  let body = '';
  const letters = [...term];
  for (let i = 0; i < letters.length;) {
    const ch = letters[i] as string;
    let n = 1;
    while (letters[i + n] === ch) n++;
    body += n === 1 ? `${ch}+` : `${ch}{${n},}`;
    i += n;
  }
  if (mode === 'word') return `^${body}$`;
  if (mode === 'prefix') return `^${body}`;
  return body;
}

interface Matcher {
  readonly patterns: readonly RegExp[];
  readonly allow: ReadonlySet<string>;
}

function buildMatcher(lists: readonly ProfanityList[]): Matcher {
  return {
    patterns: lists.flatMap((l) =>
      l.terms.map((t) => new RegExp(termPattern(t.term, t.mode), 'u')),
    ),
    allow: new Set(lists.flatMap((l) => l.allow.flatMap((w) => skeletons(w)))),
  };
}

/** Every list file, keyed by its file name (`profanity/<lang>.json`). */
export const PROFANITY_LISTS = Object.freeze(
  Object.fromEntries(
    PROFANITY_LIST_LANGS.map((lang) => [lang, parseProfanityList(PROFANITY_LIST_DATA[lang])]),
  ),
) as Readonly<Record<ProfanityListLang, ProfanityList>>;

/**
 * Which lists apply to text in a market: the registry's `profanityLists` (Swedes use English
 * profanity too). A list that is not written yet is skipped, so a new country starts with the
 * lists that exist.
 */
function marketLists(lang: ContentLang): ProfanityList[] {
  return getLanguage(lang)
    .profanityLists.filter(hasList)
    .map((l) => PROFANITY_LISTS[l]);
}

const matchers = new Map<ContentLang, Matcher>();

function matcherFor(lang: ContentLang): Matcher {
  let m = matchers.get(lang);
  if (!m) {
    m = buildMatcher(marketLists(lang));
    matchers.set(lang, m);
  }
  return m;
}

function isProfaneToken(token: string, matcher: Matcher): boolean {
  const variants = skeletons(token);
  if (variants.some((v) => v === '' || matcher.allow.has(v))) return false;
  return variants.some((v) => matcher.patterns.some((p) => p.test(v)));
}

interface Span {
  readonly start: number;
  readonly end: number;
}

/** Character spans of profane tokens (or runs of spaced single letters) in `text`. */
function profaneSpans(text: string, lang: ContentLang): Span[] {
  const matcher = matcherFor(lang);
  const tokens = [...text.matchAll(/\S+/gu)].map((m) => ({
    start: m.index,
    end: m.index + m[0].length,
    text: m[0],
    single: skeletons(m[0]).every((s) => [...s].length === 1),
  }));
  // Group consecutive single-letter tokens ("f u c k") so the run is judged as one word.
  const groups: (typeof tokens)[] = [];
  for (const token of tokens) {
    const prev = groups[groups.length - 1];
    if (token.single && prev?.[prev.length - 1]?.single) prev.push(token);
    else groups.push([token]);
  }
  const spans: Span[] = [];
  for (const group of groups) {
    const first = group[0] as (typeof tokens)[number];
    const last = group[group.length - 1] as (typeof tokens)[number];
    if (isProfaneToken(group.map((t) => t.text).join(''), matcher)) {
      spans.push({ start: first.start, end: last.end });
    }
  }
  return spans;
}

/** True if `text` contains a blocked term for the market `lang` (sv applies sv + en lists). */
export function containsProfanity(text: string, lang: ContentLang): boolean {
  return profaneSpans(text, lang).length > 0;
}

/** Replaces each profane token with `****`, keeping everything else unchanged. */
export function maskProfanity(text: string, lang: ContentLang): string {
  let out = '';
  let last = 0;
  for (const span of profaneSpans(text, lang)) {
    out += text.slice(last, span.start) + '****';
    last = span.end;
  }
  return out + text.slice(last);
}

export interface ProfanityExport {
  readonly description: string;
  readonly terms: readonly {
    lang: ProfanityListLang;
    term: string;
    mode: ProfanityMode;
    pattern: string;
  }[];
  readonly allow: readonly { lang: ProfanityListLang; word: string; skeleton: string }[];
}

/** The flat form `data/profanity.json` that the DB track loads into `profanity_terms`. */
export function buildProfanityExport(): ProfanityExport {
  const lists = Object.values(PROFANITY_LISTS);
  return {
    description:
      'Generated from packages/content/profanity/*.json by `npm run profanity -w @bokstavsjakt/content`. Do not edit. `pattern` is a POSIX/JS regex over token skeletons; the algorithm is in packages/content/test-vectors/profanity.json.',
    terms: lists.flatMap((l) =>
      l.terms.map((t) => ({
        lang: l.lang,
        term: t.term,
        mode: t.mode,
        pattern: termPattern(t.term, t.mode),
      })),
    ),
    allow: lists.flatMap((l) =>
      l.allow.map((w) => ({ lang: l.lang, word: w, skeleton: skeletons(w)[0] as string })),
    ),
  };
}
