import { normalize } from '@bokstavsjakt/game-core';
import enList from '../profanity/en.json';
import roList from '../profanity/ro.json';
import svList from '../profanity/sv.json';
import { validateBundleMeta, type BundleMeta } from './licences';
import type { ContentLang } from './types';

/**
 * Profanity filter (FR-090, CNT-5, BJ-230). Term lists are data (`profanity/{sv,en}.json`); this
 * matcher and the SQL port (`bj.is_profane`, `bj.mask_profanity`) share
 * `test-vectors/profanity.json`, whose description is the normative algorithm.
 */

/** `word`: whole token · `prefix`: token starts with the term · `substring`: anywhere. */
export type ProfanityMode = 'word' | 'prefix' | 'substring';
export type ProfanityListLang = 'sv' | 'en' | 'ro';
const LIST_LANGS: readonly ProfanityListLang[] = ['sv', 'en', 'ro'];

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

/** Which lists apply to text in a market: Swedes use English profanity too. */
const MARKET_LISTS: Record<ContentLang, readonly ProfanityListLang[]> = {
  sv: ['sv', 'en'],
  ro: ['ro', 'en'],
};

const MODES: readonly ProfanityMode[] = ['word', 'prefix', 'substring'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Validates a parsed list file. Throws with the reason on malformed data. */
export function parseProfanityList(data: unknown): ProfanityList {
  if (!isRecord(data)) throw new Error('profanity list: expected an object');
  const { lang, meta, terms, allow } = data;
  if (!LIST_LANGS.includes(lang as ProfanityListLang)) {
    throw new Error('profanity list: lang must be sv, en or ro');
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
 * Comparison skeletons of one token: leetspeak mapped, normalised like answers (game-core,
 * Swedish rules) and stripped of everything that is not a letter. `1` is ambiguous (i or l), so
 * a token containing it yields a second variant.
 */
export function skeletons(token: string): string[] {
  const variants = token.includes('1') ? ['i', 'l'] : ['i'];
  return variants.map((one) => {
    let mapped = '';
    for (const ch of token) mapped += ch === '1' ? one : (LEET[ch] ?? ch);
    return normalize(mapped, 'sv').replace(NON_LETTER, '');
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

export const PROFANITY_LISTS: Readonly<Record<ProfanityListLang, ProfanityList>> = {
  sv: parseProfanityList(svList),
  en: parseProfanityList(enList),
  ro: parseProfanityList(roList),
};

const matchers = new Map<ContentLang, Matcher>();

function matcherFor(lang: ContentLang): Matcher {
  let m = matchers.get(lang);
  if (!m) {
    m = buildMatcher(MARKET_LISTS[lang].map((l) => PROFANITY_LISTS[l]));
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
