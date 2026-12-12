import {
  CATEGORY_THEMES,
  defaultCategoryIds,
  getCategoryLibrary,
  type Category,
  type ContentLang,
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
import { DEFAULT_GAME_LANGUAGE } from '@/countries';

/**
 * Öva själv (FR-074, BJ-216): offline solo practice. Everything here is bundled data and pure
 * functions, so a round needs no network call. Scoring is by dictionary only (OQ-12): 10 points
 * for a known word that starts with the letter, 0 otherwise. Practice follows the game country
 * (OQ-70): its library, letters and word lists.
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
export function soloCategories(lang: ContentLang = DEFAULT_GAME_LANGUAGE): SoloCategory[] {
  return getCategoryLibrary(lang).filter(
    (c): c is SoloCategory => isSoloCategory(c) && c.familySafe && MVP_THEMES.has(c.theme),
  );
}

/** The classic defaults that have a word list (Stad, Land, Flod eller sjö, Djur, Växt, …). */
export function defaultSoloCategoryIds(lang: ContentLang = DEFAULT_GAME_LANGUAGE): string[] {
  const ids = new Set(soloCategories(lang).map((c) => c.id));
  return defaultCategoryIds(lang).filter((id) => ids.has(id));
}

/** Resolves stored ids to categories, dropping unknown ones; falls back to the defaults. */
export function resolveSoloCategories(
  ids: readonly string[],
  lang: ContentLang = DEFAULT_GAME_LANGUAGE,
): SoloCategory[] {
  const byId = new Map(soloCategories(lang).map((c) => [c.id, c]));
  const picked = ids.flatMap((id) => {
    const c = byId.get(id);
    return c ? [c] : [];
  });
  if (picked.length >= SOLO_MIN_CATEGORIES) return picked.slice(0, SOLO_MAX_CATEGORIES);
  return defaultSoloCategoryIds(lang).flatMap((id) => {
    const c = byId.get(id);
    return c ? [c] : [];
  });
}

export const mathRandomInt: RandomInt = (n) => Math.floor(Math.random() * n);

/** The country's default letter pool (sv: all but Q, W, X, Z; ro: A–Z minus K, Q, W, X, Y). */
export function soloLetterPool(lang: ContentLang = DEFAULT_GAME_LANGUAGE): string[] {
  return defaultPool(lang);
}

export function randomSoloLetter(
  rng: RandomInt = mathRandomInt,
  lang: ContentLang = DEFAULT_GAME_LANGUAGE,
): string {
  return drawLetter(soloLetterPool(lang), [], rng).letter;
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
  lang: ContentLang = DEFAULT_GAME_LANGUAGE,
): { rows: SoloRow[]; total: number } {
  const rows = categories.map((category, i) => {
    const answer = sanitizeAnswer(answers[i] ?? '');
    const known =
      answer !== '' &&
      startsWithLetter(answer, letter, lang) &&
      isKnownWord(category.dict, answer, lang);
    return { category, answer, known, points: known ? SOLO_POINTS_KNOWN : 0 };
  });
  return { rows, total: rows.reduce((sum, r) => sum + r.points, 0) };
}
