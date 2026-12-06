import { isDictionaryType, isKnownWord as contentIsKnownWord } from '@bokstavsjakt/content';

/**
 * "✓ Känt ord" in the app (CNT-2, BJ-211): true when the answer, normalised with game-core's
 * `normalize` (å, ä and ö stay distinct), is in the bundled word list `type`. The lists ship in the
 * app bundle (no runtime download); each lookup set is built on first use. The server answers the
 * same question from `dictionary_entries`, and both sides are checked against the shared parity
 * vectors (packages/content/test-vectors/dictionary-lookup.json).
 *
 * `type` is a room category's `dict`: null (no list) and a list this app version does not bundle
 * (a newer server) are both "not known", never an error.
 */
export function isKnownWord(type: string | null, answer: string): boolean {
  if (type === null || !isDictionaryType(type)) return false;
  return contentIsKnownWord('sv', type, answer);
}
