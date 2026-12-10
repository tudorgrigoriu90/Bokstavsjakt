import { GameCoreError } from './errors';

/** A random source: returns an integer in `[0, n)`, uniformly. Injected so rules stay pure. */
export type RandomInt = (n: number) => number;

export interface LetterDraw {
  /** The drawn letter. */
  letter: string;
  /** Letters used in this game after the draw (reset to `[letter]` when the pool was exhausted). */
  used: string[];
  /** Pool letters still available for later draws. */
  remaining: string[];
}

/**
 * Draws a letter uniformly from `pool − used` (PRD §6.1). No letter repeats within a game until
 * the pool is exhausted; then `used` starts over, never with the letter drawn last. Duplicate pool entries and used letters outside
 * the pool are ignored. An empty pool is `invalid_settings`.
 */
export function drawLetter(
  pool: readonly string[],
  used: readonly string[],
  rng: RandomInt,
): LetterDraw {
  const letters = [...new Set(pool)];
  if (letters.length === 0) throw new GameCoreError('invalid_settings', 'letters');
  let usedInPool = [...new Set(used)].filter((l) => letters.includes(l));
  let available = letters.filter((l) => !usedInPool.includes(l));
  if (available.length === 0) {
    // The pool starts over, but not with the letter just played (BJ-400).
    const last = used.at(-1);
    usedInPool = [];
    available = letters.length > 1 ? letters.filter((l) => l !== last) : letters;
  }
  const index = rng(available.length);
  if (!Number.isInteger(index) || index < 0 || index >= available.length) {
    throw new RangeError(`rng returned ${index} for n = ${available.length}`);
  }
  const letter = available[index] as string;
  return {
    letter,
    used: [...usedInPool, letter],
    remaining: letters.filter((l) => l !== letter && !usedInPool.includes(l)),
  };
}

/**
 * Deterministic RNG (mulberry32) for tests, bots and replays. Never use it for the real draw.
 */
export function createSeededRng(seed: number): RandomInt {
  let state = seed >>> 0;
  return (n) => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    const unit = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    return Math.floor(unit * n);
  };
}

const UINT32_RANGE = 4294967296;

/**
 * Cryptographic RNG from a `getRandomValues`-style source (Web Crypto, expo-crypto). Uses
 * rejection sampling so every value in `[0, n)` is equally likely. The server draws with
 * `gen_random_bytes` instead (BJ-116).
 */
export function createCryptoRng(fillRandom: (buffer: Uint32Array) => void): RandomInt {
  const buffer = new Uint32Array(1);
  return (n) => {
    if (!Number.isInteger(n) || n < 1 || n > UINT32_RANGE) {
      throw new RangeError(`n must be an integer in [1, 2^32], got ${n}`);
    }
    const limit = UINT32_RANGE - (UINT32_RANGE % n);
    for (;;) {
      fillRandom(buffer);
      const value = buffer[0] as number;
      if (value < limit) return value % n;
    }
  };
}
