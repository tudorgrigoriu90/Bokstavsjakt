import { containsProfanity, labelIn, type ContentLang } from '@bokstavsjakt/content';
import {
  categoryNameKey,
  FREE_CUSTOM_CATEGORY_LIMIT,
  isValidCategoryName,
  MAX_CATEGORIES,
  type Category,
} from '@bokstavsjakt/game-core';

import type { PickerGroup, PickerItem } from './catalogue';
import { DEFAULT_GAME_LANGUAGE } from '@/countries';

export type CustomProblem = 'length' | 'max' | 'limit' | 'duplicate' | 'library' | 'profanity';

export type CustomCheck =
  | { ok: true; category: Category }
  | { ok: false; problem: Exclude<CustomProblem, 'library'> }
  | { ok: false; problem: 'library'; item: PickerItem; locked: boolean };

/** NFC, whitespace runs collapsed, trimmed: the form the server stores (docs/API.md §6). */
export function tidyCategoryName(raw: string): string {
  return raw.normalize('NFC').replace(/\s+/gu, ' ').trim();
}

/** Free hosts may add custom categories while below the limit; Pro only within 15 in total. */
export function customLimit(pro: boolean): number | null {
  return pro ? null : FREE_CUSTOM_CATEGORY_LIMIT;
}

/**
 * Client mirror of the server rules for a new custom category (BJ-202, FR-061, OQ-43), checked
 * in the order the host can act on them: 2–30 characters, room not full (15), free limit of 3,
 * not already in the room, not a library/pack/seasonal name (the library one is offered
 * instead: it has "Känt ord" and does not count toward the limit), and no profanity (the room language's market).
 * The server checks all of this again.
 */
export function checkCustomName(
  raw: string,
  selected: readonly Category[],
  groups: readonly PickerGroup[],
  pro: boolean,
  /** The room's language (OQ-69, OQ-70): name keys, library names and profanity market. */
  lang: ContentLang = DEFAULT_GAME_LANGUAGE,
): CustomCheck {
  const name = tidyCategoryName(raw);
  if (!isValidCategoryName(name)) return { ok: false, problem: 'length' };
  if (selected.length >= MAX_CATEGORIES) return { ok: false, problem: 'max' };
  const limit = customLimit(pro);
  if (limit !== null && selected.filter((c) => c.custom).length >= limit) {
    return { ok: false, problem: 'limit' };
  }
  const key = categoryNameKey(name, lang);
  if (selected.some((c) => categoryNameKey(c.name, lang) === key)) {
    return { ok: false, problem: 'duplicate' };
  }
  for (const group of groups) {
    const item = group.items.find((i) => categoryNameKey(labelIn(i.name, lang), lang) === key);
    // A selected library category has the same name, so it was caught as a duplicate above.
    if (item) return { ok: false, problem: 'library', item, locked: group.locked };
  }
  if (containsProfanity(name, lang)) return { ok: false, problem: 'profanity' };
  return { ok: true, category: { id: null, name, custom: true, dict: null } };
}
