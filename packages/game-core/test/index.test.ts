import { RULES_VERSION } from '../src';

describe('game-core', () => {
  it('exposes a positive integer rules version', () => {
    expect(Number.isInteger(RULES_VERSION)).toBe(true);
    expect(RULES_VERSION).toBeGreaterThan(0);
  });
});
