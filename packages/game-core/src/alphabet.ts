import type { ErrorCode } from './errors';
import type { LanguageInput } from './languages';
import { resolveLanguage } from './languages';

/** The language's letters in collation order (sv: A–Z, Å, Ä, Ö; PRD §6.1). */
export function alphabet(lang: LanguageInput): string[] {
  return [...resolveLanguage(lang).alphabet];
}

/** The default letter pool (sv: everything but Q, W, X, Z). */
export function defaultPool(lang: LanguageInput): string[] {
  return [...resolveLanguage(lang).defaultPool];
}

/**
 * Checks a host-chosen letter pool: non-empty, no duplicates, every entry an alphabet letter
 * (exact upper-case NFC form). Returns `null` when valid, else `invalid_settings`.
 */
export function validatePool(pool: readonly string[], lang: LanguageInput): ErrorCode | null {
  const letters = resolveLanguage(lang).alphabet;
  if (pool.length === 0) return 'invalid_settings';
  if (new Set(pool).size !== pool.length) return 'invalid_settings';
  return pool.every((l) => letters.includes(l)) ? null : 'invalid_settings';
}
