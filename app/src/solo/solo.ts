import {
  CATEGORY_THEMES,
  DEFAULT_CATEGORY_IDS,
  getCategoryLibrary,
  type Category,
} from '@bokstavsjakt/content';
import {
  defaultPool,
  drawLetter,
  MAX_CATEGORIES,
  MIN_CATEGORIES,
  sanitizeAnswer,
  startsWithLetter,
  TIME_PRESETS,
  type RandomInt,
} from '@bokstavsjakt/game-core';

import { isKnownWord } from '../dictionary/knownWord';

/**
 * Öva själv (FR-074, BJ-216): offline solo practice. Everything here is bundled data and pure
 * functions, so a round needs no network call. Scoring is by dictionary only (OQ-12): 10 points
 * for a known word that starts with the letter, 0 otherwise.
 */
export const SOLO_POINTS_KNOWN = 10;
export const SOLO_MIN_CATEGORIES = MIN_CATEGORIES;
export const SOLO_MAX_CATEGORIES = MAX_CATEGORIES;
export const SOLO_TIMES: readonly number[] = Object.values(TIME_PRESETS);
export const SOLO_DEFAULT_SECONDS = TIME_PRESETS.normal;

/** A category that has a word list. */
export type SoloCategory = Category & { readonly dict: NonNullable<Category['dict']> };

function isSoloCategory(c: Category): c is SoloCategory {
  return c.dict !== null;
}

const MVP_THEMES = new Set(CATEGORY_THEMES.filter((t) => t.phase === 'mvp').map((t) => t.id));

/** Dictionary-backed, family-safe MVP categories: the only ones solo practice can score. */
export function soloCategories(): SoloCategory[] {
  return getCategoryLibrary('sv').filter(
    (c): c is SoloCategory => isSoloCategory(c) && c.familySafe && MVP_THEMES.has(c.theme),
  );
}

/** The classic defaults that have a word list (Stad, Land, Flod eller sjö, Djur, Växt, …). */
export function defaultSoloCategoryIds(): string[] {
  const ids = new Set(soloCategories().map((c) => c.id));
  return DEFAULT_CATEGORY_IDS.filter((id) => ids.has(id));
}

/** Resolves stored ids to categories, dropping unknown ones; falls back to the defaults. */
export function resolveSoloCategories(ids: readonly string[]): SoloCategory[] {
  const byId = new Map(soloCategories().map((c) => [c.id, c]));
  const picked = ids.flatMap((id) => {
    const c = byId.get(id);
    return c ? [c] : [];
  });
  if (picked.length >= SOLO_MIN_CATEGORIES) return picked.slice(0, SOLO_MAX_CATEGORIES);
  return defaultSoloCategoryIds().flatMap((id) => {
    const c = byId.get(id);
    return c ? [c] : [];
  });
}

export const mathRandomInt: RandomInt = (n) => Math.floor(Math.random() * n);

/** The default letter pool (all but Q, W, X, Z). */
export function soloLetterPool(): string[] {
  return defaultPool('sv');
}

export function randomSoloLetter(rng: RandomInt = mathRandomInt): string {
  return drawLetter(soloLetterPool(), [], rng).letter;
}

export interface SoloRow {
  category: SoloCategory;
  answer: string;
  known: boolean;
  points: number;
}

export function scoreSolo(
  letter: string,
  categories: readonly SoloCategory[],
  answers: readonly string[],
): { rows: SoloRow[]; total: number } {
  const rows = categories.map((category, i) => {
    const answer = sanitizeAnswer(answers[i] ?? '');
    const known =
      answer !== '' && startsWithLetter(answer, letter, 'sv') && isKnownWord(category.dict, answer);
    return { category, answer, known, points: known ? SOLO_POINTS_KNOWN : 0 };
  });
  return { rows, total: rows.reduce((sum, r) => sum + r.points, 0) };
}
