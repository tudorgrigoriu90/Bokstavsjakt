import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vectors from '../test-vectors/profanity.json';
import {
  CONTENT_LANGS,
  PROFANITY_LISTS,
  buildProfanityExport,
  containsProfanity,
  getCategoryLibrary,
  maskProfanity,
  parseProfanityList,
  skeletons,
  termPattern,
  labelIn,
} from '../src';
import type { ContentLang } from '../src';

/** A country's own list is checked in its rooms; a shared list (en) in Swedish rooms. */
const marketOf = (lang: string): ContentLang => CONTENT_LANGS.find((l) => l === lang) ?? 'sv';

describe('profanity test vectors (shared with SQL)', () => {
  it('targets the Swedish market', () => {
    expect(vectors.lang).toBe('sv');
    expect(vectors.cases.length).toBeGreaterThanOrEqual(40);
  });

  it.each(vectors.cases.map((c) => [c.name, c] as const))('%s', (_name, c) => {
    expect(containsProfanity(c.input, 'sv')).toBe(c.profane);
    expect(maskProfanity(c.input, 'sv')).toBe(c.masked);
  });
});

describe('skeletons', () => {
  it('maps leetspeak, folds diacritics and drops non-letters', () => {
    expect(skeletons('F.Ü.C.K!')).toEqual(['fuck']);
    expect(skeletons('@$$')).toEqual(['ass']);
    expect(skeletons('1337')).toEqual(['ieet', 'leet']);
    expect(skeletons('Åsa-Öberg')).toEqual(['åsaöberg']);
  });
});

describe('termPattern', () => {
  it('lets single letters repeat and keeps double letters double', () => {
    expect(termPattern('fuck', 'substring')).toBe('f+u+c+k+');
    expect(termPattern('fitta', 'word')).toBe('^f+i+t{2,}a+$');
    expect(termPattern('kuk', 'prefix')).toBe('^k+u+k+');
  });
});

describe('parseProfanityList', () => {
  const valid = {
    lang: 'sv',
    meta: {
      source: 'x',
      licence: 'LicenseRef-Original',
      url: null,
      retrieved: '2026-12-01',
      count: 1,
    },
    terms: [{ term: 'abc', mode: 'word' }],
    allow: ['abcd'],
  };

  it('accepts a valid list', () => {
    expect(parseProfanityList(valid).terms).toEqual([{ term: 'abc', mode: 'word' }]);
  });

  it.each([
    ['not an object', null, /expected an object/],
    ['bad lang', { ...valid, lang: 'de' }, /lang/],
    ['terms not an array', { ...valid, terms: {} }, /arrays/],
    ['allow not an array', { ...valid, allow: 'x' }, /arrays/],
    ['bad mode', { ...valid, terms: [{ term: 'abc', mode: 'fuzzy' }] }, /invalid term/],
    ['term not a string', { ...valid, terms: [{ term: 1, mode: 'word' }] }, /invalid term/],
    ['term not an object', { ...valid, terms: ['abc'] }, /invalid term/],
    ['term not in skeleton form', { ...valid, terms: [{ term: 'A-b', mode: 'word' }] }, /skeleton/],
    ['empty allow entry', { ...valid, allow: [''] }, /allow/],
    ['non-string allow entry', { ...valid, allow: [3] }, /allow/],
    ['count mismatch', { ...valid, meta: { ...valid.meta, count: 2 } }, /count/],
    ['bad licence', { ...valid, meta: { ...valid.meta, licence: 'GPL-3.0' } }, /allow-list/],
  ])('rejects %s', (_name, data, message) => {
    expect(() => parseProfanityList(data)).toThrow(message);
  });
});

describe('shipped lists', () => {
  it('are compact when hand-made (OQ-8) and duplicate-free', () => {
    for (const list of Object.values(PROFANITY_LISTS)) {
      // A hand-curated list stays compact; Greece's is built by a rule from Wiktionary, every
      // word in up to four spellings (BJ-435, OQ-234).
      expect(list.terms.length).toBeLessThanOrEqual(
        list.meta.licence === 'LicenseRef-Original' ? 60 : 1000,
      );
      const keys = list.terms.map((t) => t.term);
      expect(new Set(keys).size).toBe(keys.length);
    }
  });

  it('do not flag their own allow-list words', () => {
    for (const list of Object.values(PROFANITY_LISTS)) {
      const market = marketOf(list.lang);
      for (const word of list.allow) expect(containsProfanity(word, market)).toBe(false);
    }
  });

  it('flag every listed term', () => {
    for (const list of Object.values(PROFANITY_LISTS)) {
      const market = marketOf(list.lang);
      for (const t of list.terms) expect(containsProfanity(t.term, market)).toBe(true);
    }
  });

  it('pass every built-in category name (BJ-200 AC3)', () => {
    for (const c of getCategoryLibrary('sv')) {
      expect(containsProfanity(labelIn(c.name, 'sv'), 'sv')).toBe(false);
      expect(containsProfanity(c.name.en, 'sv')).toBe(false);
    }
  });
});

describe('data/profanity.json export for the DB track', () => {
  it('is up to date (run `npm run profanity -w @bokstavsjakt/content`)', () => {
    const file = readFileSync(join(__dirname, '../data/profanity.json'), 'utf8');
    expect(file).toBe(JSON.stringify(buildProfanityExport(), null, 2) + '\n');
  });

  it('has patterns that behave like the TS matcher', () => {
    const data = buildProfanityExport();
    expect(data.terms.length).toBe(
      Object.values(PROFANITY_LISTS).reduce((n, l) => n + l.terms.length, 0),
    );
    const fitta = data.terms.find((t) => t.term === 'fitta');
    expect(fitta).toEqual({ lang: 'sv', term: 'fitta', mode: 'word', pattern: '^f+i+t{2,}a+$' });
    expect(data.allow).toContainEqual({ lang: 'sv', word: 'fittja', skeleton: 'fittja' });
    expect(data.allow).toContainEqual({ lang: 'ro', word: 'fag', skeleton: 'fag' });
  });

  it('keeps market lists apart: Romanian allow words do not clear Swedish rooms', () => {
    expect(containsProfanity('fag', 'ro')).toBe(false);
    expect(containsProfanity('fag', 'sv')).toBe(true);
    expect(containsProfanity('pizdă', 'ro')).toBe(true);
    expect(containsProfanity('pizdă', 'sv')).toBe(false);
  });
});
