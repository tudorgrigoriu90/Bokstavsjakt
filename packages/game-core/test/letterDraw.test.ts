import {
  createCryptoRng,
  createSeededRng,
  defaultPool,
  drawLetter,
  GameCoreError,
  type RandomInt,
} from '../src';

/** An RNG that replays fixed values. */
const fixed =
  (...values: number[]): RandomInt =>
  () => {
    const v = values.shift();
    if (v === undefined) throw new Error('no more values');
    return v;
  };

describe('drawLetter', () => {
  it('draws from pool minus used, in pool order', () => {
    const result = drawLetter(['A', 'B', 'C', 'D'], ['B'], fixed(1));
    expect(result).toEqual({ letter: 'C', used: ['B', 'C'], remaining: ['A', 'D'] });
  });

  it('passes the number of remaining letters to the rng', () => {
    const calls: number[] = [];
    drawLetter(['A', 'B', 'C'], ['A'], (n) => {
      calls.push(n);
      return 0;
    });
    expect(calls).toEqual([2]);
  });

  it('never repeats a letter until the pool is exhausted, then starts over', () => {
    const pool = defaultPool('sv');
    const rng = createSeededRng(42);
    let used: string[] = [];
    const firstCycle: string[] = [];
    for (const _ of pool) {
      const r = drawLetter(pool, used, rng);
      firstCycle.push(r.letter);
      used = r.used;
    }
    expect([...firstCycle].sort()).toEqual([...pool].sort());
    expect(used).toHaveLength(pool.length);

    const next = drawLetter(pool, used, rng);
    expect(next.used).toEqual([next.letter]);
    expect(next.letter).not.toBe(used.at(-1));
    expect(next.remaining).toHaveLength(pool.length - 1);
  });

  it('ignores used letters outside the pool and duplicate pool entries', () => {
    expect(drawLetter(['A', 'A', 'B'], ['Z', 'A'], fixed(0))).toEqual({
      letter: 'B',
      used: ['A', 'B'],
      remaining: [],
    });
  });

  it('restarts when used covers the whole pool, never with the letter just played (BJ-400)', () => {
    expect(drawLetter(['A', 'B'], ['B', 'A'], fixed(0))).toEqual({
      letter: 'B',
      used: ['B'],
      remaining: ['A'],
    });
    for (let i = 0; i < 2; i++) {
      expect(drawLetter(['A', 'B', 'C'], ['A', 'C', 'B'], fixed(i)).letter).not.toBe('B');
    }
    // A one-letter pool can only repeat.
    expect(drawLetter(['A'], ['A'], fixed(0)).letter).toBe('A');
  });

  it('is deterministic with a seeded rng', () => {
    const pool = defaultPool('sv');
    const seq = (seed: number): string[] => {
      const rng = createSeededRng(seed);
      let used: string[] = [];
      return Array.from({ length: 10 }, () => {
        const r = drawLetter(pool, used, rng);
        used = r.used;
        return r.letter;
      });
    };
    expect(seq(7)).toEqual(seq(7));
    expect(seq(7)).not.toEqual(seq(8));
  });

  it('throws invalid_settings for an empty pool', () => {
    expect(() => drawLetter([], [], fixed(0))).toThrow(GameCoreError);
    try {
      drawLetter([], [], fixed(0));
    } catch (e) {
      expect((e as GameCoreError).code).toBe('invalid_settings');
      expect((e as GameCoreError).path).toBe('letters');
    }
  });

  it.each([-1, 2, 0.5, Number.NaN])('rejects an rng result of %p', (v) => {
    expect(() => drawLetter(['A', 'B'], [], fixed(v))).toThrow(RangeError);
  });

  it('each letter is within ±5 % of uniform over 100 000 seeded draws', () => {
    const pool = defaultPool('sv');
    const rng = createSeededRng(2026);
    const counts = new Map<string, number>(pool.map((l) => [l, 0]));
    let used: string[] = [];
    const draws = 100_000;
    for (let i = 0; i < draws; i++) {
      const r = drawLetter(pool, used, rng);
      used = r.used;
      counts.set(r.letter, (counts.get(r.letter) ?? 0) + 1);
    }
    const expected = draws / pool.length;
    for (const count of counts.values()) {
      expect(Math.abs(count - expected) / expected).toBeLessThanOrEqual(0.05);
    }
  });

  it('a single fresh draw is uniform (first letter of a game)', () => {
    const pool = defaultPool('sv');
    const rng = createSeededRng(99);
    const counts = new Map<string, number>();
    const draws = 100_000;
    for (let i = 0; i < draws; i++) {
      const { letter } = drawLetter(pool, [], rng);
      counts.set(letter, (counts.get(letter) ?? 0) + 1);
    }
    const expected = draws / pool.length;
    expect(counts.size).toBe(pool.length);
    for (const count of counts.values()) {
      expect(Math.abs(count - expected) / expected).toBeLessThanOrEqual(0.05);
    }
  });
});

describe('createSeededRng', () => {
  it('returns integers in [0, n)', () => {
    const rng = createSeededRng(1);
    for (let i = 0; i < 1000; i++) {
      const v = rng(7);
      expect(Number.isInteger(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(7);
    }
  });
});

describe('createCryptoRng', () => {
  it('maps random words to [0, n) without modulo bias (rejection sampling)', () => {
    // 2^32 = 4294967296; for n = 3 the largest unbiased limit is 4294967295 (3 · 1431655765).
    const words = [4294967295, 4294967294, 5];
    const rng = createCryptoRng((buf) => {
      buf[0] = words.shift() ?? 0;
    });
    expect(rng(3)).toBe(4294967294 % 3);
    expect(rng(3)).toBe(5 % 3);
  });

  it('works with the platform crypto source', () => {
    const rng = createCryptoRng((buf) => {
      globalThis.crypto.getRandomValues(buf);
    });
    for (let i = 0; i < 200; i++) {
      const v = rng(25);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(25);
    }
  });

  it.each([0, -1, 1.5, 2 ** 32 + 1])('rejects n = %p', (n) => {
    const rng = createCryptoRng(() => undefined);
    expect(() => rng(n)).toThrow(RangeError);
  });
});
