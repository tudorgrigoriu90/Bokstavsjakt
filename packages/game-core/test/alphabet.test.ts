import vectors from '../test-vectors/alphabet.json';
import fixture from './fixtures/language-xx.json';
import {
  alphabet,
  defaultPool,
  getLanguage,
  GameCoreError,
  LANGUAGE_CODES,
  parseLanguageDefinition,
  validatePool,
} from '../src';

interface AlphabetCase {
  name: string;
  input: { op: 'alphabet' | 'defaultPool' | 'validatePool'; pool?: string[] };
  expected: unknown;
}

describe('alphabet vectors', () => {
  const lang = vectors.language as 'sv';
  it.each((vectors.cases as AlphabetCase[]).map((c) => [c.name, c] as const))('%s', (_n, c) => {
    switch (c.input.op) {
      case 'alphabet':
        expect(alphabet(lang)).toEqual(c.expected);
        break;
      case 'defaultPool':
        expect(defaultPool(lang)).toEqual(c.expected);
        break;
      case 'validatePool':
        expect(validatePool(c.input.pool ?? [], lang)).toEqual(c.expected);
        break;
    }
  });
});

describe('alphabet (sv)', () => {
  it('has 29 distinct letters with Å, Ä and Ö after Z', () => {
    const a = alphabet('sv');
    expect(a).toHaveLength(29);
    expect(new Set(a).size).toBe(29);
    expect(a.slice(-4)).toEqual(['Z', 'Å', 'Ä', 'Ö']);
  });

  it('default pool has 25 letters, excludes Q W X Z and keeps Å Ä Ö', () => {
    const p = defaultPool('sv');
    expect(p).toHaveLength(25);
    for (const l of ['Q', 'W', 'X', 'Z']) expect(p).not.toContain(l);
    for (const l of ['Å', 'Ä', 'Ö']) expect(p).toContain(l);
  });

  it('returns copies so callers cannot mutate the language data', () => {
    const a = alphabet('sv') as string[];
    a.pop();
    expect(alphabet('sv')).toHaveLength(29);
  });

  it('lists the built-in languages', () => {
    expect(LANGUAGE_CODES).toContain('sv');
    expect(getLanguage('sv').locale).toBe('sv-SE');
  });

  it('throws for an unknown language code', () => {
    expect(() => getLanguage('zz' as 'sv')).toThrow(GameCoreError);
  });
});

describe('fixture language (data only, no code changes)', () => {
  const xx = parseLanguageDefinition(fixture);

  it('loads alphabet and pool from JSON', () => {
    expect(alphabet(xx)).toEqual(['A', 'B', 'C', 'Ď']);
    expect(defaultPool(xx)).toEqual(['A', 'B', 'Ď']);
    expect(validatePool(['C'], xx)).toBeNull();
    expect(validatePool(['Å'], xx)).toBe('invalid_settings');
  });
});

describe('parseLanguageDefinition rejects bad data', () => {
  const base = {
    code: 'xx',
    locale: 'xx-XX',
    timeZone: 'UTC',
    alphabet: ['A', 'B'],
    defaultPool: ['A'],
    neverFold: [],
    folding: {},
    articles: [],
    monthsShort: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'],
  };

  it('accepts the minimal definition', () => {
    expect(parseLanguageDefinition(base).code).toBe('xx');
  });

  it.each<[string, unknown]>([
    ['not an object', 'sv'],
    ['null', null],
    ['an array', []],
    ['missing code', { ...base, code: undefined }],
    ['empty code', { ...base, code: '' }],
    ['non-string locale', { ...base, locale: 3 }],
    ['alphabet not an array', { ...base, alphabet: 'AB' }],
    ['empty alphabet', { ...base, alphabet: [], defaultPool: [] }],
    ['multi-char letter', { ...base, alphabet: ['A', 'CH'] }],
    ['lower-case letter', { ...base, alphabet: ['A', 'b'] }],
    ['duplicate letter', { ...base, alphabet: ['A', 'A'] }],
    ['non-NFC letter', { ...base, alphabet: ['A', 'Å'] }],
    ['letter that is not a string', { ...base, alphabet: ['A', 1] }],
    ['pool outside alphabet', { ...base, defaultPool: ['C'] }],
    ['empty pool', { ...base, defaultPool: [] }],
    ['neverFold not lower-cased alphabet letter', { ...base, neverFold: ['c'] }],
    ['folding not an object', { ...base, folding: [] }],
    ['folding null', { ...base, folding: null }],
    ['folding key multi-char', { ...base, folding: { ab: 'a' } }],
    ['folding value not a string', { ...base, folding: { é: 1 } }],
    ['folding an alphabet letter', { ...base, folding: { a: 'b' } }],
    ['folding a never-fold letter', { ...base, neverFold: ['b'], folding: { b: 'a' } }],
    ['article with space', { ...base, articles: ['de la'] }],
    ['article upper-case', { ...base, articles: ['The'] }],
    ['empty article', { ...base, articles: [''] }],
    ['11 month names', { ...base, monthsShort: base.monthsShort.slice(1) }],
    ['empty month name', { ...base, monthsShort: ['', ...base.monthsShort.slice(1)] }],
  ])('%s', (_name, data) => {
    expect(() => parseLanguageDefinition(data)).toThrow(/Invalid language definition/);
  });
});

describe('GameCoreError', () => {
  it('carries the API error code and an optional path', () => {
    const e = new GameCoreError('invalid_settings', 'letters');
    expect(e.code).toBe('invalid_settings');
    expect(e.path).toBe('letters');
    expect(e.message).toBe('invalid_settings: letters');
    expect(e).toBeInstanceOf(Error);
    expect(new GameCoreError('room_full').message).toBe('room_full');
    expect(new GameCoreError('room_full').path).toBeNull();
  });
});
