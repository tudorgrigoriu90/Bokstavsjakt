import { createSeededRng } from '@bokstavsjakt/game-core';

import {
  defaultSoloCategoryIds,
  mathRandomInt,
  randomSoloLetter,
  resolveSoloCategories,
  scoreSolo,
  SOLO_TIMES,
  soloCategories,
  soloLetterPool,
} from './solo';

describe('solo categories', () => {
  it('offers only dictionary-backed, family-safe MVP categories', () => {
    const cats = soloCategories();
    expect(cats.length).toBeGreaterThan(15);
    expect(cats.every((c) => c.dict !== null && c.familySafe && c.theme !== 'skola')).toBe(true);
    expect(cats.some((c) => c.id === 'klassiker.sak')).toBe(false);
  });

  it('defaults to the classic categories with a word list', () => {
    expect(defaultSoloCategoryIds()).toEqual([
      'klassiker.stad',
      'klassiker.land',
      'klassiker.flod-sjo',
      'klassiker.djur',
      'klassiker.vaxt',
      'klassiker.fornamn',
      'klassiker.yrke',
    ]);
  });

  it('resolves stored ids and falls back to the defaults when too few are valid', () => {
    expect(
      resolveSoloCategories(['klassiker.djur', 'klassiker.land', 'nope', 'klassiker.stad']).map(
        (c) => c.id,
      ),
    ).toEqual(['klassiker.djur', 'klassiker.land', 'klassiker.stad']);
    expect(resolveSoloCategories(['klassiker.djur', 'klassiker.sak']).map((c) => c.id)).toEqual(
      defaultSoloCategoryIds(),
    );
    const many = soloCategories().map((c) => c.id);
    expect(resolveSoloCategories(many)).toHaveLength(15);
  });
});

describe('letters and times', () => {
  it('draws from the default pool (no Q, W, X, Z)', () => {
    const pool = soloLetterPool();
    expect(pool).not.toContain('Q');
    expect(pool).toContain('Ö');
    const letter = randomSoloLetter(createSeededRng(1));
    expect(pool).toContain(letter);
    expect(pool).toContain(randomSoloLetter());
    expect(mathRandomInt(1)).toBe(0);
  });

  it('uses the room time presets', () => {
    expect(SOLO_TIMES).toEqual([60, 90, 120, 180]);
  });
});

describe('scoreSolo', () => {
  const cats = resolveSoloCategories(['klassiker.stad', 'klassiker.djur', 'klassiker.land']);

  it('gives 10 points per known word with the right letter, 0 otherwise', () => {
    const { rows, total } = scoreSolo('K', cats, ['  Kiruna ', 'Katt', 'Kanada']);
    expect(rows.map((r) => [r.answer, r.known, r.points])).toEqual([
      ['Kiruna', true, 10],
      ['Katt', true, 10],
      ['Kanada', true, 10],
    ]);
    expect(total).toBe(30);
  });

  it('scores empty, unknown and wrong-letter answers as 0', () => {
    const { rows, total } = scoreSolo('K', cats, ['', 'Kxqzv', 'Sverige']);
    expect(rows.map((r) => r.points)).toEqual([0, 0, 0]);
    expect(rows[2]?.known).toBe(false);
    expect(total).toBe(0);
    expect(scoreSolo('K', cats, []).rows[0]?.answer).toBe('');
  });

  it('keeps Å, Ä and Ö distinct from A and O', () => {
    const { rows } = scoreSolo('A', cats, ['', 'Älg', '']);
    expect(rows[1]?.known).toBe(false);
    expect(scoreSolo('Ä', cats, ['', 'Älg', '']).rows[1]?.known).toBe(true);
  });
});
