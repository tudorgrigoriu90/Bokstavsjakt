import { DEFAULT_CATEGORIES, type Category } from '@bokstavsjakt/game-core';

import { PROFANE } from '../../../test/profanity';
import { pickerGroups } from './catalogue';
import { checkCustomName, customLimit, tidyCategoryName } from './customCategory';

const custom = (name: string): Category => ({ id: null, name, custom: true, dict: null });
const groups = pickerGroups({ pro: false, packs: [], allPacks: false }, new Date('2026-05-01'));
const check = (raw: string, selected: readonly Category[] = DEFAULT_CATEGORIES, pro = false) =>
  checkCustomName(raw, selected, groups, pro);

describe('custom category rules (BJ-202)', () => {
  it('tidies whitespace like the server', () => {
    expect(tidyCategoryName('  Saker   i\tköket ')).toBe('Saker i köket');
  });

  it('accepts a fresh name as a custom category without dictionary', () => {
    expect(check('  Saker i en  ryggsäck ')).toEqual({
      ok: true,
      category: custom('Saker i en ryggsäck'),
    });
  });

  it('needs 2–30 characters', () => {
    expect(check('A')).toEqual({ ok: false, problem: 'length' });
    expect(check('   ')).toEqual({ ok: false, problem: 'length' });
    expect(check('Å'.repeat(31))).toEqual({ ok: false, problem: 'length' });
    expect(check('Åö').ok).toBe(true);
    expect(check('Ö'.repeat(30)).ok).toBe(true);
  });

  it('limits free hosts to 3 custom categories, Pro only to 15 in total', () => {
    const three = [...DEFAULT_CATEGORIES.slice(0, 3), custom('Ett'), custom('Två'), custom('Tre')];
    expect(check('Fyra', three)).toEqual({ ok: false, problem: 'limit' });
    expect(check('Fyra', three, true).ok).toBe(true);
    const fifteen = Array.from({ length: 15 }, (_, i) => custom(`Egen ${i}`));
    expect(check('Sexton', fifteen, true)).toEqual({ ok: false, problem: 'max' });
    expect(customLimit(false)).toBe(3);
    expect(customLimit(true)).toBeNull();
  });

  it('rejects names already in the room, case-insensitively', () => {
    expect(check('STAD')).toEqual({ ok: false, problem: 'duplicate' });
    expect(
      check('saker i en ryggsäck', [...DEFAULT_CATEGORIES, custom('Saker i en Ryggsäck')]),
    ).toEqual({ ok: false, problem: 'duplicate' });
  });

  it('offers the library category instead of a custom copy (OQ-43)', () => {
    const result = check('sak man säger till en katt');
    expect(result).toMatchObject({ ok: false, problem: 'library', locked: false });
    expect(result.ok === false && result.problem === 'library' && result.item.id).toBe(
      'kluriga.katt',
    );
    expect(check('Melloartist')).toMatchObject({ problem: 'library', locked: true });
  });

  it('keeps å, ä and ö distinct when comparing', () => {
    expect(check('Städ').ok).toBe(true);
  });

  it('filters profanity in Swedish and English', () => {
    expect(check(`Mest ${PROFANE}`)).toEqual({ ok: false, problem: 'profanity' });
  });
});
