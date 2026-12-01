import vectors from '../test-vectors/validity.json';
import { decideValidity, reportsNeededToInvalidate, type ValidityInput } from '../src';

describe('validity vectors', () => {
  it.each(vectors.cases.map((c) => [c.name, c.input, c.expected] as const))(
    '%s',
    (_name, input, expected) => {
      expect(decideValidity(input as ValidityInput)).toEqual(expected);
    },
  );
});

describe('reportsNeededToInvalidate', () => {
  it.each<[number, number]>([
    [0, 1],
    [1, 1],
    [2, 2],
    [3, 2],
    [4, 3],
    [49, 25],
  ])('%d eligible reviewers → %d reports', (eligible, needed) => {
    expect(reportsNeededToInvalidate(eligible)).toBe(needed);
  });

  it('agrees with decideValidity for every room size up to 50', () => {
    for (let n = 2; n <= 50; n++) {
      const ids = Array.from({ length: n }, (_, i) => `p${i}`);
      const eligible = n - 1;
      const needed = reportsNeededToInvalidate(eligible);
      const decide = (count: number): boolean =>
        decideValidity({
          authorId: 'p0',
          activePlayerIds: ids,
          reporterIds: ids.slice(1, 1 + count),
          autoInvalid: null,
          hostOverride: null,
        }).valid;
      expect(decide(needed)).toBe(false);
      expect(decide(needed - 1)).toBe(true);
    }
  });
});
