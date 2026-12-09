import type { ContentLang } from '@bokstavsjakt/content';
import {
  rankPlayers,
  sanitizeAnswer,
  scoreCategory,
  startsWithLetter,
} from '@bokstavsjakt/game-core';

import { isKnownWord } from '../dictionary/knownWord';
import type { SoloCategory } from './solo';

/**
 * Scoring for games played on one device — against bots (BJ-218) or pass-and-play (BJ-219). Same
 * rules as a room (PRD §6.7) without peer review: an answer is valid when it is a known word that
 * starts with the letter, then unique 10, shared 5, invalid 0 per category. Nothing leaves the
 * device.
 */
export interface LocalSheet {
  id: string;
  /** null for the player in a game against bots ("You"). */
  name: string | null;
  answers: readonly string[];
}

export interface LocalGamePlayer {
  id: string;
  name: string | null;
  answers: string[];
  valid: boolean[];
  points: number[];
  total: number;
  rank: number;
}

export interface LocalGame {
  letter: string;
  categories: SoloCategory[];
  /** In rank order; ties keep the sheet order. */
  players: LocalGamePlayer[];
}

export interface ScoreLocalGameInput {
  letter: string;
  categories: readonly SoloCategory[];
  sheets: readonly LocalSheet[];
  lang: ContentLang;
}

export function scoreLocalGame({
  letter,
  categories,
  sheets,
  lang,
}: ScoreLocalGameInput): LocalGame {
  const rows = sheets.map((s) => ({
    id: s.id,
    name: s.name,
    answers: categories.map((_, i) => sanitizeAnswer(s.answers[i] ?? '')),
    valid: [] as boolean[],
    points: [] as number[],
  }));
  categories.forEach((category, ci) => {
    const cells = rows.map((r) => {
      const text = r.answers[ci] ?? '';
      const valid =
        text !== '' &&
        startsWithLetter(text, letter, lang) &&
        isKnownWord(category.dict, text, lang);
      r.valid.push(valid);
      return { text, valid };
    });
    const { points } = scoreCategory(cells, { soleSurvivorBonus: false }, lang);
    rows.forEach((r, ri) => r.points.push(points[ri] ?? 0));
  });
  const byId = new Map(rows.map((r) => [r.id, r]));
  const players: LocalGamePlayer[] = [];
  for (const ranked of rankPlayers(
    rows.map((r) => ({ userId: r.id, total: r.points.reduce((a, b) => a + b, 0) })),
  )) {
    const row = byId.get(ranked.userId);
    if (row) players.push({ ...row, total: ranked.total, rank: ranked.rank });
  }
  return { letter, categories: [...categories], players };
}
