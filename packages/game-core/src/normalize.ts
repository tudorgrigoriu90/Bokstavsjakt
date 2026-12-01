import type { LanguageDefinition, LanguageInput } from './languages';
import { resolveLanguage } from './languages';

const COMBINING_MARKS = /[̀-ͯ]/gu;
const WHITESPACE_RUN = /\s+/gu;
const EDGE_NON_ALNUM = /^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu;

/** Lower-case → folded form per the language map, then drop leftover combining marks. */
function fold(text: string, def: LanguageDefinition): string {
  let out = '';
  for (const ch of text) out += def.folding[ch] ?? ch;
  return out.replace(COMBINING_MARKS, '');
}

/** Collapse whitespace, trim, strip non-letter/digit characters at both ends. */
function tidy(text: string): string {
  return text.replace(WHITESPACE_RUN, ' ').trim().replace(EDGE_NON_ALNUM, '');
}

/**
 * Comparison form of an answer (PRD §6.5). The original text is always what is displayed; this
 * form is only used for duplicate matching, the first-letter rule and dictionary lookups.
 *
 * Steps (pinned by `test-vectors/normalize.json`, mirrored by SQL in BJ-116):
 * NFC → locale lower-case → fold (language map, then strip U+0300–U+036F) → collapse whitespace
 * and trim → strip leading/trailing non-letters/digits → remove one leading article when a word
 * follows it, then tidy once more.
 */
export function normalize(text: string, lang: LanguageInput): string {
  const def = resolveLanguage(lang);
  const lowered = text.normalize('NFC').toLocaleLowerCase(def.locale);
  const tidied = tidy(fold(lowered, def));
  const space = tidied.indexOf(' ');
  // `tidied` ends in a letter or digit, so whatever follows the article is never empty.
  if (space !== -1 && def.articles.includes(tidied.slice(0, space))) {
    return tidy(tidied.slice(space + 1));
  }
  return tidied;
}
