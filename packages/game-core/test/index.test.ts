import { ERROR_CODES, getLanguage, RULES_VERSION, resolveLanguage } from '../src';

describe('game-core', () => {
  it('exposes a positive integer rules version', () => {
    expect(Number.isInteger(RULES_VERSION)).toBe(true);
    expect(RULES_VERSION).toBeGreaterThan(0);
  });

  it('lists every API error code exactly once', () => {
    expect(new Set(ERROR_CODES).size).toBe(ERROR_CODES.length);
    expect(ERROR_CODES).toEqual(expect.arrayContaining(['invalid_settings', 'pro_required']));
  });

  it('resolves a language code or passes a definition through', () => {
    const sv = getLanguage('sv');
    expect(resolveLanguage('sv')).toBe(sv);
    expect(resolveLanguage(sv)).toBe(sv);
  });
});
