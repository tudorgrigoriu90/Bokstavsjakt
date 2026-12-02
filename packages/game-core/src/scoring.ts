import type { LanguageInput } from './languages';
import type { DuplicateGroup } from './match';
import { groupDuplicates } from './match';

/** Valid and unique within the category (PRD §6.7). */
export const POINTS_UNIQUE = 10;
/** Valid and shared with at least one other player. */
export const POINTS_SHARED = 5;
/** "Ensam kvar": the only valid answer in the category, when the host enabled it. */
export const POINTS_SOLE_SURVIVOR = 15;

export interface CategoryAnswer {
  /** The answer as submitted (sanitised). */
  text: string;
  /** Outcome of `decideValidity`. */
  valid: boolean;
}

export interface ScoringOptions {
  soleSurvivorBonus: boolean;
}

export interface CategoryScore {
  /** Points per answer, in input order. */
  points: number[];
  /** Groups of valid answers (members are input indices), for "×N" badges. */
  groups: DuplicateGroup[];
}

/**
 * Scores one category (PRD §6.7). Only valid answers are grouped, so an invalid duplicate never
 * makes a valid answer "shared". Unique valid → 10, shared valid → 5, everything else → 0; with
 * the sole-survivor bonus, a category with exactly one valid answer gives it 15.
 */
export function scoreCategory(
  answers: readonly CategoryAnswer[],
  options: ScoringOptions,
  lang: LanguageInput,
): CategoryScore {
  // Invalid answers become '' so they keep their index but join no group.
  const groups = groupDuplicates(
    answers.map((a) => (a.valid ? a.text : '')),
    lang,
  );
  const points = answers.map(() => 0);
  const validCount = groups.reduce((n, g) => n + g.members.length, 0);
  for (const group of groups) {
    const value =
      group.members.length > 1
        ? POINTS_SHARED
        : options.soleSurvivorBonus && validCount === 1
          ? POINTS_SOLE_SURVIVOR
          : POINTS_UNIQUE;
    for (const member of group.members) points[member] = value;
  }
  return { points, groups };
}

/**
 * Element-wise sum of equal-length rows: round totals from per-category points, game totals from
 * per-round totals.
 */
export function sumRows(rows: readonly (readonly number[])[]): number[] {
  const width = rows[0]?.length ?? 0;
  const totals = new Array<number>(width).fill(0);
  for (const row of rows) {
    if (row.length !== width) throw new RangeError('rows must have equal length');
    row.forEach((value, i) => {
      totals[i] = (totals[i] as number) + value;
    });
  }
  return totals;
}

export interface RankInput {
  userId: string;
  total: number;
}

export interface RankedPlayer extends RankInput {
  /** 1-based place; ties share a place and the next place is skipped (1, 1, 3). */
  rank: number;
}

/** Standard competition ranking by total, highest first; ties keep their input order. */
export function rankPlayers(players: readonly RankInput[]): RankedPlayer[] {
  const sorted = players
    .map((p, i) => ({ p, i }))
    .sort((a, b) => b.p.total - a.p.total || a.i - b.i)
    .map(({ p }) => p);
  return sorted.map((p) => ({
    userId: p.userId,
    total: p.total,
    rank: sorted.findIndex((q) => q.total === p.total) + 1,
  }));
}
