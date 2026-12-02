import vectors from '../test-vectors/scoring.json';
import {
  POINTS_SHARED,
  POINTS_SOLE_SURVIVOR,
  POINTS_UNIQUE,
  rankPlayers,
  scoreCategory,
  sumRows,
  type CategoryAnswer,
  type RankInput,
} from '../src';

type ScoringCase =
  | {
      name: string;
      input: { op: 'scoreCategory'; soleSurvivorBonus: boolean; answers: CategoryAnswer[] };
      expected: unknown;
    }
  | { name: string; input: { op: 'totals'; rows: number[][] }; expected: unknown }
  | { name: string; input: { op: 'rank'; players: RankInput[] }; expected: unknown };

describe('scoring vectors', () => {
  const lang = vectors.language as 'sv';
  it.each((vectors.cases as ScoringCase[]).map((c) => [c.name, c] as const))('%s', (_n, c) => {
    switch (c.input.op) {
      case 'scoreCategory':
        expect(
          scoreCategory(c.input.answers, { soleSurvivorBonus: c.input.soleSurvivorBonus }, lang),
        ).toEqual(c.expected);
        break;
      case 'totals':
        expect(sumRows(c.input.rows)).toEqual(c.expected);
        break;
      case 'rank':
        expect(rankPlayers(c.input.players)).toEqual(c.expected);
        break;
    }
  });
});

describe('scoring rules', () => {
  it('uses the PRD point values', () => {
    expect([POINTS_UNIQUE, POINTS_SHARED, POINTS_SOLE_SURVIVOR]).toEqual([10, 5, 15]);
  });

  it('game total is the sum of round totals', () => {
    const round1 = sumRows([
      [10, 5],
      [10, 0],
    ]);
    const round2 = sumRows([
      [5, 15],
      [0, 10],
    ]);
    expect(sumRows([round1, round2])).toEqual([25, 30]);
  });

  it('rejects rows of different lengths', () => {
    expect(() => sumRows([[1, 2], [3]])).toThrow(RangeError);
  });

  it('does not mutate its inputs', () => {
    const players = [
      { userId: 'a', total: 1 },
      { userId: 'b', total: 2 },
    ];
    rankPlayers(players);
    expect(players.map((p) => p.userId)).toEqual(['a', 'b']);
  });
});
