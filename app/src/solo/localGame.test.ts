import { botWords } from './bots';
import { scoreLocalGame } from './localGame';
import { resolveSoloCategories } from './solo';

const cats = resolveSoloCategories([]).slice(0, 3);

function word(i: number, letter = 'S'): string {
  const category = cats[i];
  const w = category ? botWords(category, letter, 'sv')[0] : undefined;
  if (w === undefined) throw new Error('missing test fixture');
  return w;
}

describe('scoreLocalGame (BJ-219)', () => {
  it('scores sheets on one device with the game-core rules', () => {
    const game = scoreLocalGame({
      letter: 'S',
      categories: cats,
      lang: 'sv',
      sheets: [
        { id: 'p1', name: 'Anna', answers: [word(0), ` ${word(1)} `, 'Xyzzy'] },
        { id: 'p2', name: 'Bo', answers: [word(0).toUpperCase(), '', word(2, 'B')] },
        { id: 'p3', name: 'Cia', answers: [] },
      ],
    });
    expect(game.players.map((p) => [p.name, p.points, p.total, p.rank])).toEqual([
      ['Anna', [5, 10, 0], 15, 1],
      ['Bo', [5, 0, 0], 5, 2],
      ['Cia', [0, 0, 0], 0, 3],
    ]);
    expect(game.players[0]?.answers[1]).toBe(word(1));
    expect(game.players[0]?.valid).toEqual([true, true, false]);
    expect(game.players[1]?.valid).toEqual([true, false, false]);
  });

  it('gives tied players the same rank and keeps their order', () => {
    const game = scoreLocalGame({
      letter: 'S',
      categories: cats,
      lang: 'sv',
      sheets: [
        { id: 'a', name: 'A', answers: [] },
        { id: 'b', name: 'B', answers: [] },
      ],
    });
    expect(game.players.map((p) => [p.id, p.rank])).toEqual([
      ['a', 1],
      ['b', 1],
    ]);
  });
});
