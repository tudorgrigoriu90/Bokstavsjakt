import { createSeededRng } from '@bokstavsjakt/game-core';

import { isKnownWord } from '../dictionary/knownWord';
import type * as Bots from './bots';
import { BOT_LEVELS, botAnswer, botWords, makeBots, playAgainstBots, type BotLevel } from './bots';
import { resolveSoloCategories, soloLetterPool } from './solo';

const cats = resolveSoloCategories([]);
function defined<T>(value: T | undefined): T {
  if (value === undefined) throw new Error('missing test fixture');
  return value;
}
const city = defined(cats.find((c) => c.dict === 'stad'));

function sample(level: BotLevel, seed = 7) {
  const rng = createSeededRng(seed);
  const out: string[] = [];
  for (const letter of soloLetterPool()) {
    for (const c of cats) out.push(botAnswer(c, letter, level, rng));
  }
  return out;
}

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

describe('bots (BJ-218)', () => {
  it('only answer with dictionary words that start with the letter', () => {
    const rng = createSeededRng(1);
    for (const letter of ['B', 'S', 'Ö']) {
      for (const c of cats) {
        const a = botAnswer(c, letter, 'hard', rng);
        if (a === '') continue;
        expect(isKnownWord(c.dict, a, 'sv')).toBe(true);
        expect(a[0]).toBe(letter);
      }
    }
  });

  it('harder bots answer more often and pick rarer (longer) words', () => {
    const answered = (level: BotLevel) => sample(level).filter((a) => a !== '');
    const rate = (level: BotLevel) => answered(level).length;
    expect(rate('easy')).toBeLessThan(rate('medium'));
    expect(rate('medium')).toBeLessThan(rate('hard'));
    const len = (level: BotLevel) => avg(answered(level).map((a) => a.length));
    expect(len('easy')).toBeLessThan(len('hard'));
  });

  it('is reproducible with the same seed', () => {
    expect(sample('medium', 42)).toEqual(sample('medium', 42));
  });

  it('gives up on a letter the list has no words for', () => {
    expect(
      botAnswer(
        city,
        'Å',
        'hard',
        () => 0,
        'sv',
        () => [],
      ),
    ).toBe('');
    expect(botWords(city, 'Æ', 'sv')).toEqual([]);
  });

  it('show the original spelling where the bundle has one (BJ-425)', () => {
    jest.isolateModules(() => {
      jest.doMock('@bokstavsjakt/content', () => ({
        ...jest.requireActual<object>('@bokstavsjakt/content'),
        getDictionary: () => ({
          entries: ['sao paulo', 'stockholm'],
          display: { 'sao paulo': 'São Paulo' },
        }),
      }));
      const fresh = jest.requireActual<typeof Bots>('./bots');
      expect(fresh.botWords(city, 'S', 'sv')).toEqual(['Stockholm', 'São Paulo']);
    });
    jest.dontMock('@bokstavsjakt/content');
  });

  it('has no words for a category without a list and caches lookups', () => {
    expect(botWords({ ...city, dict: 'none' } as unknown as typeof city, 'S', 'sv')).toEqual([]);
    expect(botWords(city, 'S', 'sv')).toBe(botWords(city, 'S', 'sv'));
    // A broken random source cannot make a bot answer outside its pool.
    expect(
      botAnswer(
        city,
        'S',
        'hard',
        (n) => (n === 1000 ? 0 : n),
        'sv',
        () => ['Sala'],
      ),
    ).toBe('');
  });

  it('treats missing player answers as empty', () => {
    const game = playAgainstBots({
      letter: 'S',
      categories: cats.slice(0, 2),
      answers: [],
      bots: [],
      lang: 'sv',
    });
    expect(game.me.answers).toEqual(['', '']);
    expect(game.me.total).toBe(0);
  });

  it('names 1–5 bots at one level', () => {
    expect(makeBots(3, 'hard').map((b) => b.level)).toEqual(['hard', 'hard', 'hard']);
    expect(new Set(makeBots(5, 'easy').map((b) => b.name)).size).toBe(5);
    expect(makeBots(9, 'easy')).toHaveLength(5);
    expect(BOT_LEVELS).toEqual(['easy', 'medium', 'hard']);
  });

  it('scores the player and the bots with the normal rules', () => {
    const three = cats.slice(0, 3);
    const letter = 'S';
    const [w0, w1] = three.map((c) => defined(botWords(c, letter, 'sv')[0]));
    const [b1, b2] = makeBots(2, 'easy');
    const first = defined(w0);
    const one = defined(b1);
    const two = defined(b2);
    // Bot 1 copies the player's first answer and misses the rest; bot 2 answers nothing.
    const game = playAgainstBots({
      letter,
      categories: three,
      answers: [first, defined(w1), 'Xyzzy'],
      bots: [one, two],
      lang: 'sv',
      answer: (bot, i) => (bot.id === one.id && i === 0 ? first : ''),
    });
    expect(game.me.points).toEqual([5, 10, 0]);
    expect(game.me.valid).toEqual([true, true, false]);
    expect(game.me.total).toBe(15);
    expect(game.players.find((p) => p.id === one.id)?.points).toEqual([5, 0, 0]);
    expect(game.players.map((p) => [p.id, p.rank])).toEqual([
      ['me', 1],
      [one.id, 2],
      [two.id, 3],
    ]);
  });

  it('plays a seeded game end to end', () => {
    const game = playAgainstBots({
      letter: 'B',
      categories: cats,
      answers: cats.map(() => ''),
      bots: makeBots(3, 'hard'),
      lang: 'sv',
      rng: createSeededRng(3),
    });
    expect(game.players).toHaveLength(4);
    expect(game.me.total).toBe(0);
    expect(Math.max(...game.players.map((p) => p.total))).toBeGreaterThan(0);
  });
});
