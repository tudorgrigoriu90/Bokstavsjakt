// A profanity list built from recorded candidate lists (BJ-435). Greece has no open, usable
// profanity list; the Greek Wiktionary categories of vulgar and insulting words are the
// candidates (coordinator decision 12). The rule, so the list can be rebuilt and reviewed:
// single words only; a candidate that is a word of one of the country's dictionaries is left out
// (an insult that is also an animal or a place must stay a valid answer), and so is a word the
// country allows by name (an everyday word such as "βιάσου", hurry up); every term is blocked
// as a whole word, in each form a player types: profanity skeletons use the default country's
// rules, which keep accents and the final ς (OQ-203), so a term is written with and without
// accents and with ς or σ at the end. `npm run profanity-list -w @bokstavsjakt/pipeline -- <code>`
// writes `packages/content/profanity/<code>.json`.

import type { ProfanityList } from '@bokstavsjakt/content';
import { parseSeedList } from './bundle';
import { inScript } from './names';

const stripMarks = (word: string): string =>
  word.normalize('NFD').replace(/[̀-ͯ]/gu, '').normalize('NFC');

/** The skeletons a player can produce for `word`: with and without marks, ς or σ at the end. */
export function skeletonForms(word: string, locale: string): string[] {
  const lower = word.normalize('NFC').toLocaleLowerCase(locale);
  const forms = [lower, stripMarks(lower)].flatMap((w) => [
    w,
    w.replace(/ς$/u, 'σ'),
    w.replace(/σ$/u, 'ς'),
  ]);
  return [...new Set(forms)];
}

/** One-word entries of a seed list written in `script`, once each, in file order. */
export function singleWords(text: string, script: string): string[] {
  const letters = inScript(script);
  const words = parseSeedList(text).filter((w) => /^\p{L}+$/u.test(w) && letters.test(w));
  return [...new Set(words)];
}

export interface ProfanityBuild {
  readonly kept: readonly string[];
  readonly dropped: readonly string[];
  /** Candidates left out because the country allows them (lower-case). */
  readonly allowed: readonly string[];
  readonly list: ProfanityList & { readonly policy: string };
}

/** The list file: kept candidates as whole-word terms in every skeleton form, sorted. */
export function buildProfanityList(input: {
  readonly lang: string;
  readonly locale: string;
  readonly candidates: readonly string[];
  /** Folded words of the country's dictionary entries (multi-word entries split). */
  readonly dictionaryWords: ReadonlySet<string>;
  readonly fold: (word: string) => string;
  readonly meta: { source: string; licence: string; url: string | null; retrieved: string };
  readonly policy: string;
  /** Everyday words that are never blocked, as written (PipelineCountry.profanityAllow). */
  readonly allow?: readonly string[];
}): ProfanityBuild {
  const lower = (w: string) => w.normalize('NFC').toLocaleLowerCase(input.locale);
  const allow = new Set((input.allow ?? []).map(lower));
  const allowed = input.candidates.filter((w) => allow.has(lower(w)));
  const collides = (w: string) => input.dictionaryWords.has(input.fold(w));
  const rest = input.candidates.filter((w) => !allow.has(lower(w)));
  const kept = rest.filter((w) => !collides(w));
  const dropped = rest.filter(collides);
  // Lower-case, NFC, letters only: already the skeleton form (parseProfanityList checks it).
  // Code-point order; the terms are distinct (a Set), so no two compare equal.
  const terms = [...new Set(kept.flatMap((w) => skeletonForms(w, input.locale)))].sort((a, b) =>
    a < b ? -1 : 1,
  );
  return {
    kept,
    dropped,
    allowed,
    list: {
      lang: input.lang as ProfanityList['lang'],
      meta: { ...input.meta, count: terms.length } as ProfanityList['meta'],
      policy: input.policy,
      terms: terms.map((term) => ({ term, mode: 'word' as const })),
      allow: [...allow].flatMap((w) => skeletonForms(w, input.locale)),
    },
  };
}
