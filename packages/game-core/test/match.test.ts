import grouping from '../test-vectors/grouping.json';
import sameAnswer from '../test-vectors/same-answer.json';
import { groupDuplicates, isSameAnswer, isToleratedTypo, TYPO_TOLERANCE_MIN_LENGTH } from '../src';

describe('same-answer vectors', () => {
  const lang = sameAnswer.language as 'sv';
  it.each(sameAnswer.cases.map((c) => [c.name, c.input, c.expected] as const))(
    '%s',
    (_name, input, expected) => {
      expect(isSameAnswer(input.a, input.b, lang)).toBe(expected);
      // The relation is symmetric.
      expect(isSameAnswer(input.b, input.a, lang)).toBe(expected);
    },
  );
});

describe('grouping vectors', () => {
  const lang = grouping.language as 'sv';
  it.each(grouping.cases.map((c) => [c.name, c.input, c.expected] as const))(
    '%s',
    (_name, input, expected) => {
      expect(groupDuplicates(input, lang)).toEqual(expected);
    },
  );
});

describe('isToleratedTypo (BJ-378)', () => {
  it.each<[string, string, boolean]>([
    ['abcd', 'abcd', false], // equal is not a typo (handled before)
    ['abcd', 'bacd', true],
    ['abcd', 'abdc', true],
    ['abcd', 'acbd', true],
    ['abcd', 'badc', false], // two swaps
    ['abcd', 'abce', false], // other substitution
    ['abcd', 'abc', false], // deletion
    ['göteborg', 'goteborg', true],
    ['västerås', 'västeras', true],
    ['mälaren', 'malaren', true],
    ['mälaren', 'melaren', false],
    ['åsa', 'äsa', false], // å vs ä is not a dropped ring or dots
    ['abc', 'cab', false],
  ])('%s / %s → %s', (a, b, same) => {
    expect(isToleratedTypo(a, b)).toBe(same);
    expect(isToleratedTypo(b, a)).toBe(same);
  });

  it('counts code points, not UTF-16 units', () => {
    expect(isToleratedTypo('a😀b', 'a😁b')).toBe(false);
    expect(isToleratedTypo('a😀b', 'ab😀')).toBe(true);
  });
});

describe('typo tolerance constant', () => {
  it('is 6 characters (PRD §6.5)', () => {
    expect(TYPO_TOLERANCE_MIN_LENGTH).toBe(6);
  });
});
