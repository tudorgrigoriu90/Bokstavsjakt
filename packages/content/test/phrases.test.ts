import {
  QUICK_PHRASES,
  REACTION_EMOJI,
  containsProfanity,
  getQuickPhrase,
  isReactionEmoji,
} from '../src';

describe('quick phrases (BJ-220, FR-081)', () => {
  it('has at least 20 phrases with stable slug ids', () => {
    expect(QUICK_PHRASES.length).toBeGreaterThanOrEqual(20);
    for (const p of QUICK_PHRASES) expect(p.id).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    expect(new Set(QUICK_PHRASES.map((p) => p.id)).size).toBe(QUICK_PHRASES.length);
  });

  it('includes the PRD examples', () => {
    const sv = QUICK_PHRASES.map((p) => p.text.sv);
    expect(sv).toEqual(
      expect.arrayContaining(['Snyggt!', 'Det där räknas inte 😅', 'En runda till?']),
    );
  });

  it.each(['sv', 'en', 'ro'] as const)('has unique, short, clean %s texts', (lang) => {
    const texts = QUICK_PHRASES.map((p) => p.text[lang]);
    expect(new Set(texts).size).toBe(texts.length);
    for (const t of texts) {
      expect(t.trim()).toBe(t);
      expect([...t].length).toBeGreaterThanOrEqual(2);
      expect([...t].length).toBeLessThanOrEqual(40);
      expect(containsProfanity(t, 'sv')).toBe(false);
    }
  });

  it('looks phrases up by id', () => {
    expect(getQuickPhrase('snyggt')?.text.en).toBe('Nice one!');
    expect(getQuickPhrase('snyggt')?.text.ro).toBe('Frumos!');
    expect(getQuickPhrase('nope')).toBeUndefined();
  });
});

describe('reaction emoji', () => {
  it('is a small fixed set of distinct emoji', () => {
    expect(REACTION_EMOJI.length).toBeGreaterThanOrEqual(6);
    expect(REACTION_EMOJI.length).toBeLessThanOrEqual(10);
    expect(new Set(REACTION_EMOJI).size).toBe(REACTION_EMOJI.length);
    for (const e of REACTION_EMOJI) expect(e).toMatch(/^\p{Extended_Pictographic}/u);
  });

  it('validates input against the set', () => {
    expect(isReactionEmoji('👏')).toBe(true);
    expect(isReactionEmoji('💩')).toBe(false);
    expect(isReactionEmoji('')).toBe(false);
  });
});
