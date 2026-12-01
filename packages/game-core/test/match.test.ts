import grouping from '../test-vectors/grouping.json';
import sameAnswer from '../test-vectors/same-answer.json';
import {
  groupDuplicates,
  isSameAnswer,
  osaDistance,
  TYPO_TOLERANCE_MAX_DISTANCE,
  TYPO_TOLERANCE_MIN_LENGTH,
} from '../src';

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

describe('osaDistance', () => {
  it.each<[string, string, number]>([
    ['', '', 0],
    ['', 'abc', 3],
    ['abc', '', 3],
    ['abc', 'abc', 0],
    ['abc', 'abd', 1],
    ['abc', 'acb', 1],
    ['abc', 'ab', 1],
    ['ab', 'ba', 1],
    ['ca', 'abc', 3], // OSA (restricted) distance; unrestricted Damerau-Levenshtein would be 2
    ['kitten', 'sitting', 3],
    ['göteborg', 'goteborg', 1],
  ])('%s → %s = %d', (a, b, d) => {
    expect(osaDistance(a, b)).toBe(d);
    expect(osaDistance(b, a)).toBe(d);
  });

  it('counts code points, not UTF-16 units', () => {
    expect(osaDistance('a😀b', 'a😁b')).toBe(1);
  });
});

describe('typo tolerance constant', () => {
  it('is 6 characters and distance 1 (PRD §6.5)', () => {
    expect(TYPO_TOLERANCE_MIN_LENGTH).toBe(6);
    expect(TYPO_TOLERANCE_MAX_DISTANCE).toBe(1);
  });
});
