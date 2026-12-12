import type { LanguageInput } from './languages';
import { resolveLanguage } from './languages';
import { normalize, normalizeKeepingArticle } from './normalize';

/** Maximum answer length in code points (PRD §6.4). Inputs cap here; the schema rejects more. */
export const MAX_ANSWER_LENGTH = 40;

/** Why an answer is invalid before any review: blank, or the first-letter rule failed. */
export type AutoInvalidReason = 'empty' | 'wrong_letter';

/**
 * Cleans an answer for storage and display (PRD §6.4): NFC, whitespace runs → one space, trim,
 * then at most 40 code points (trimmed again so a cut never leaves a trailing space).
 */
export function sanitizeAnswer(raw: string): string {
  const cleaned = raw.normalize('NFC').replace(/\s+/gu, ' ').trim();
  const points = [...cleaned];
  return points.length <= MAX_ANSWER_LENGTH
    ? cleaned
    : points.slice(0, MAX_ANSWER_LENGTH).join('').trimEnd();
}

/** True when the text has at most 40 code points. */
export function isAnswerLengthValid(text: string): boolean {
  return [...text].length <= MAX_ANSWER_LENGTH;
}

/**
 * First-letter rule (PRD §6.4): the normalised answer must begin with the round letter, with or
 * without its leading article (BJ-386: "The Who" is valid for T and W). Å, Ä and Ö are distinct
 * letters, so "Ål" is valid for Å and not for A. The letter may be given in either case.
 */
export function startsWithLetter(answer: string, letter: string, lang: LanguageInput): boolean {
  const def = resolveLanguage(lang);
  // The letter is lower-cased, never the answer upper-cased: upper-casing loses accents in some
  // locales (Greek drops the tonos), and both sides are compared in folded lower-case form.
  const wanted = letter.normalize('NFC').toLocaleLowerCase(def.locale);
  return (
    [...normalize(answer, def)][0] === wanted ||
    (def.firstLetterArticle === 'either' && [...normalizeKeepingArticle(answer, def)][0] === wanted)
  );
}

/**
 * Automatic invalidity, decided before review: `empty` (hidden from validation, 0 points) or
 * `wrong_letter` (shown struck through, not reportable); `null` when the answer may be reviewed.
 * Profanity is decided by the content filter, not here.
 */
export function autoInvalidReason(
  answer: string,
  letter: string,
  lang: LanguageInput,
): AutoInvalidReason | null {
  if (normalize(answer, lang).length === 0) return 'empty';
  return startsWithLetter(answer, letter, lang) ? null : 'wrong_letter';
}

/** Scripts a room alphabet may be written in; another script gets no keyboard hint. */
const SCRIPTS: readonly RegExp[] = [
  /\p{Script=Latin}/u,
  /\p{Script=Greek}/u,
  /\p{Script=Cyrillic}/u,
];

const scriptOf = (ch: string): RegExp | undefined => SCRIPTS.find((script) => script.test(ch));

/**
 * True when the answer starts with a letter of another script than the room's alphabet: a Latin
 * keyboard in a Greek room ("Athina", or a Latin "A" that looks like the Greek "Α"). The app then
 * asks the player to switch the keyboard instead of saying "wrong letter" (BJ-434, OQ-230). The
 * first letter is read the way the first-letter rule reads it (after the article).
 */
export function typedInOtherScript(answer: string, lang: LanguageInput): boolean {
  const def = resolveLanguage(lang);
  const first = [...normalize(answer, def)][0];
  if (first === undefined) return false;
  const typed = scriptOf(first);
  return typed !== undefined && !typed.test(def.alphabet[0] as string);
}
