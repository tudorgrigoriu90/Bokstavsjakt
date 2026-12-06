import vectors from '../../../packages/content/test-vectors/dictionary-lookup.json';
import { isKnownWord } from './knownWord';

describe('isKnownWord (BJ-211)', () => {
  it('agrees with the 1 000 shared TS/SQL parity vectors', () => {
    expect(vectors.cases).toHaveLength(1000);
    const wrong = vectors.cases.filter((c) => isKnownWord(c.dict, c.answer) !== c.known);
    expect(wrong).toEqual([]);
  });

  it('normalises like the server but never folds Å, Ä and Ö', () => {
    expect(isKnownWord('stad', '  göteborg! ')).toBe(true);
    expect(isKnownWord('stad', 'Goteborg')).toBe(false);
    expect(isKnownWord('land', 'Österrike')).toBe(true);
    expect(isKnownWord('land', 'Osterrike')).toBe(false);
  });

  it('is false for empty answers, categories without a list and unknown list types', () => {
    expect(isKnownWord('stad', '   ')).toBe(false);
    expect(isKnownWord(null, 'Göteborg')).toBe(false);
    // A newer server may name a list this app version does not bundle.
    expect(isKnownWord('kommande-lista', 'Göteborg')).toBe(false);
  });
});
