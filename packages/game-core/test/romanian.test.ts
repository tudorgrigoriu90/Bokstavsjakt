import vectors from '../test-vectors/ro.json';
import {
  alphabet,
  buildShareText,
  defaultPool,
  getLanguage,
  isSameAnswer,
  LANGUAGE_CODES,
  normalize,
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

  it('has the 31-letter alphabet with Ă Â Î Ș Ț as distinct letters', () => {
    expect(alphabet(lang)).toEqual(vectors.alphabet);
    expect(alphabet(lang)).toHaveLength(31);
  });

  it('has a default pool without Ă Â Q W X Y', () => {
    expect(defaultPool(lang)).toEqual(vectors.defaultPool);
    expect(validatePool(['Ș', 'Ț', 'Î'], lang)).toBeNull();
    expect(validatePool(['Å'], lang)).toBe('invalid_settings');
  });

  it('formats share dates with Romanian month names', () => {
    expect(buildShareText({ date: '2026-12-01', letter: 'Ș', points: [10] }, lang)).toBe(
      'Bokstavsjakt 1 dec · Ș · 10 p 🟩',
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
