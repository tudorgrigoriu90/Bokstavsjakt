/**
 * Capitals for UI text (BJ-437, OQ-237). `textTransform: 'uppercase'` keeps the Greek tonos on
 * some platforms ("ΆΛΛΑΞΕ"), but Greek capitals carry no accent marks: an accent goes, and where
 * it kept a vowel apart from a following ι or υ, that letter gets a dialytika (τσάι → ΤΣΑΪ). The
 * rule belongs to the script, not to a country, so it applies to Greek letters in any locale;
 * other scripts are only upper-cased in the given locale and keep their marks.
 */
export function upperCase(text: string, locale: string): string {
  return text
    .toLocaleUpperCase(locale)
    .normalize('NFD')
    .replace(/([ΑΕΗΟΥΩ])[̀́͂]([ΙΥ])(?!̈)/gu, '$1$2̈')
    .replace(/(\p{Script=Greek})[̀́̓̔͂ͅ]+/gu, '$1')
    .normalize('NFC');
}

/** Whether `text` must be upper-cased by `upperCase` instead of `textTransform` (Greek letters). */
export function ownCapitals(text: string): boolean {
  return /\p{Script=Greek}/u.test(text);
}

/** A player's initial for an avatar: the first letter as a capital, a Greek one without tonos. */
export function initialOf(name: string): string {
  return upperCase(name.trim().charAt(0), 'sv-SE');
}
