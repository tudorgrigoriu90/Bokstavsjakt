import answerVectors from '../test-vectors/answer.json';
import firstLetter from '../test-vectors/first-letter.json';
import {
  alphabet,
  autoInvalidReason,
  isAnswerLengthValid,
  MAX_ANSWER_LENGTH,
  sanitizeAnswer,
  startsWithLetter,
  typedInOtherScript,
} from '../src';

describe('first-letter vectors', () => {
  const lang = firstLetter.language as 'sv';

  it('has at least 60 cases covering every letter of the alphabet', () => {
    expect(firstLetter.cases.length).toBeGreaterThanOrEqual(60);
    const covered = new Set(
      firstLetter.cases.filter((c) => c.expected).map((c) => c.input.letter.toUpperCase()),
    );
    for (const letter of alphabet('sv')) expect(covered).toContain(letter);
  });

  it.each(firstLetter.cases.map((c) => [c.name, c.input, c.expected] as const))(
    '%s',
    (_name, input, expected) => {
      expect(startsWithLetter(input.answer, input.letter, lang)).toBe(expected);
    },
  );
});

type AnswerCase =
  | { name: string; input: { op: 'sanitize'; text: string }; expected: string }
  | {
      name: string;
      input: { op: 'autoInvalidReason'; answer: string; letter: string };
      expected: 'empty' | 'wrong_letter' | null;
    };

describe('answer vectors', () => {
  const lang = answerVectors.language as 'sv';
  it.each((answerVectors.cases as AnswerCase[]).map((c) => [c.name, c] as const))(
    '%s',
    (_name, c) => {
      if (c.input.op === 'sanitize') expect(sanitizeAnswer(c.input.text)).toBe(c.expected);
      else expect(autoInvalidReason(c.input.answer, c.input.letter, lang)).toBe(c.expected);
    },
  );
});

describe('answer length', () => {
  it('allows up to 40 code points', () => {
    expect(MAX_ANSWER_LENGTH).toBe(40);
    expect(isAnswerLengthValid('å'.repeat(40))).toBe(true);
    expect(isAnswerLengthValid('å'.repeat(41))).toBe(false);
    expect(isAnswerLengthValid('😀'.repeat(40))).toBe(true);
    expect(isAnswerLengthValid('')).toBe(true);
  });

  it('a sanitised answer always has a valid length', () => {
    expect(isAnswerLengthValid(sanitizeAnswer('x'.repeat(100)))).toBe(true);
  });
});

describe('typedInOtherScript (BJ-434: the keyboard hint)', () => {
  it('is true when a Greek room gets an answer typed on a Latin keyboard', () => {
    expect(typedInOtherScript('Athina', 'el')).toBe(true);
    // A Latin capital A looks like the Greek Α; the rest of the word is Greek.
    expect(typedInOtherScript('Aθήνα', 'el')).toBe(true);
    expect(typedInOtherScript('Η Athina', 'el')).toBe(true);
  });

  it('is true when a Latin room gets Greek letters', () => {
    expect(typedInOtherScript('Αθήνα', 'sv')).toBe(true);
  });

  it('is false for an answer in the alphabet of the room, empty or starting with a digit', () => {
    expect(typedInOtherScript('Αθήνα', 'el')).toBe(false);
    expect(typedInOtherScript('Άρτα', 'el')).toBe(false);
    expect(typedInOtherScript('Ålidhem', 'sv')).toBe(false);
    expect(typedInOtherScript('Ștefan', 'ro')).toBe(false);
    expect(typedInOtherScript('  ', 'el')).toBe(false);
    expect(typedInOtherScript('7 Up', 'el')).toBe(false);
  });

  it('is false for a script it does not know (no hint rather than a wrong one)', () => {
    expect(typedInOtherScript('東京', 'el')).toBe(false);
    expect(typedInOtherScript('Москва', 'sv')).toBe(true);
  });
});
