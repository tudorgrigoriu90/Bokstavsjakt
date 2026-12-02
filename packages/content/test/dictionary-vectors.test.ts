import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vectors from '../test-vectors/dictionary-lookup.json';
import { isDictionaryType, isKnownWord } from '../src';
import { buildDictionaryVectors, renderDictionaryVectors } from '../src/dictionary-vectors';

describe('dictionary lookup parity vectors (BJ-211)', () => {
  it('has 1 000 unique cases with a healthy mix of known and unknown answers', () => {
    expect(vectors.cases).toHaveLength(1000);
    const keys = new Set(vectors.cases.map((c) => `${c.dict}|${c.answer}`));
    expect(keys.size).toBe(1000);
    const known = vectors.cases.filter((c) => c.known).length;
    expect(known).toBeGreaterThan(300);
    expect(known).toBeLessThan(800);
  });

  it.each(vectors.cases.map((c) => [c.dict, c.answer, c.known] as const))(
    '%s: %p → %p',
    (dict, answer, known) => {
      if (!isDictionaryType(dict)) throw new Error(`unknown dict ${dict}`);
      expect(isKnownWord('sv', dict, answer)).toBe(known);
    },
  );

  it('is up to date (run `npm run vectors -w @bokstavsjakt/content`)', () => {
    const file = readFileSync(join(__dirname, '../test-vectors/dictionary-lookup.json'), 'utf8');
    expect(file).toBe(renderDictionaryVectors(buildDictionaryVectors()));
  });

  it('is deterministic for a seed and varies across seeds', () => {
    expect(buildDictionaryVectors(20, 1)).toEqual(buildDictionaryVectors(20, 1));
    expect(buildDictionaryVectors(20, 1)).not.toEqual(buildDictionaryVectors(20, 2));
  });
});
