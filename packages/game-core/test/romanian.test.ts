import vectors from '../test-vectors/ro.json';
import {
  alphabet,
  buildShareText,
  defaultPool,
  getLanguage,
  isSameAnswer,
  LANGUAGE_CODES,
  normalize,
  ROOM_LANGUAGES,
  startsWithLetter,
  validatePool,
} from '../src';

type RoCase =
  | { name: string; input: { op: 'normalize'; text: string }; expected: string }
  | {
      name: string;
      input: { op: 'firstLetter'; answer: string; letter: string };
      expected: boolean;
    }
  | { name: string; input: { op: 'sameAnswer'; a: string; b: string }; expected: boolean };

describe('Romanian language data (BJ-290)', () => {
  const lang = vectors.language as 'ro';

  it('is a built-in language loaded from data', () => {
    expect(LANGUAGE_CODES).toContain('ro');
    expect(getLanguage('ro').locale).toBe('ro-RO');
  });

  it('has the 26 base letters: diacritics are optional in Romanian answers (OQ-69)', () => {
    expect(alphabet(lang)).toEqual(vectors.alphabet);
    expect(alphabet(lang)).toHaveLength(26);
  });

  it('has a default pool without K Q W X Y', () => {
    expect(defaultPool(lang)).toEqual(vectors.defaultPool);
    expect(defaultPool(lang)).toHaveLength(21);
    expect(validatePool(['S', 'T', 'I'], lang)).toBeNull();
    expect(validatePool(['Ș'], lang)).toBe('invalid_settings');
    expect(validatePool(['Å'], lang)).toBe('invalid_settings');
  });

  it('is a room language (BJ-354)', () => {
    expect(ROOM_LANGUAGES).toEqual(expect.arrayContaining(['sv', 'ro']));
  });

  it('formats share dates with Romanian month names', () => {
    expect(buildShareText({ date: '2026-12-01', letter: 'S', points: [10] }, lang)).toBe(
      'Kubi 1 dec · S · 10 p 🟩',
    );
  });

  it.each((vectors.cases as RoCase[]).map((c) => [c.name, c] as const))('%s', (_name, c) => {
    switch (c.input.op) {
      case 'normalize':
        expect(normalize(c.input.text, lang)).toBe(c.expected);
        break;
      case 'firstLetter':
        expect(startsWithLetter(c.input.answer, c.input.letter, lang)).toBe(c.expected);
        break;
      case 'sameAnswer':
        expect(isSameAnswer(c.input.a, c.input.b, lang)).toBe(c.expected);
        break;
    }
  });
});
