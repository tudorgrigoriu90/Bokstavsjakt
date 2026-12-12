import { labelText } from '../../i18n/label';
import { DEFAULT_CATEGORIES, type Category } from '@bokstavsjakt/game-core';

import {
  filterGroups,
  itemIndex,
  moveBy,
  pairs,
  pickerGroups,
  shuffleSelection,
  toRoomCategory,
  withoutClubPreviews,
} from './catalogue';

const FREE = { pro: false, packs: [] as string[], allPacks: false };
const IN_DECEMBER = new Date('2026-12-04T12:00:00Z');
const IN_MAY = new Date('2026-05-10T12:00:00Z');

/** Deterministic PRNG (mulberry32) so shuffles are reproducible. */
function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

const custom = (name: string): Category => ({ id: null, name, custom: true, dict: null });

describe('pickerGroups', () => {
  it('lists the MVP themes, then packs, then seasonal sets (no Skola)', () => {
    const groups = pickerGroups(FREE, IN_DECEMBER);
    expect(groups[0]?.key).toBe('theme:klassiker');
    expect(groups.some((g) => g.key === 'theme:skola')).toBe(false);
    const kinds = groups.map((g) => g.kind);
    expect(kinds.indexOf('pack')).toBeGreaterThan(kinds.lastIndexOf('theme'));
    expect(kinds.indexOf('season')).toBeGreaterThan(kinds.lastIndexOf('pack'));
  });

  it('shows the Skola theme only when the schoolPacks flag is on (BJ-371)', () => {
    const groups = pickerGroups(FREE, IN_DECEMBER, false, 'sv', true);
    const skola = groups.find((g) => g.key === 'theme:skola');
    expect(skola?.items.length).toBeGreaterThan(0);
    expect(groups.map((g) => g.kind).lastIndexOf('theme')).toBe(
      groups.findIndex((g) => g.key === 'theme:skola'),
    );
  });

  it('locks packs unless owned; Pro alone unlocks none, Alla paket unlocks all', () => {
    const locked = (e: typeof FREE) =>
      pickerGroups(e, IN_DECEMBER)
        .filter((g) => g.kind === 'pack' && g.locked)
        .map((g) => g.key);
    expect(locked(FREE)).toHaveLength(6);
    expect(locked({ ...FREE, pro: true })).toHaveLength(6);
    expect(locked({ ...FREE, packs: ['melodifestivalen'] })).not.toContain('pack:melodifestivalen');
    expect(locked({ ...FREE, allPacks: true })).toEqual([]);
  });

  it('shows live Club drops after the packs, locked unless owned (BJ-341)', () => {
    const drops = (e: typeof FREE, d: Date) =>
      pickerGroups(e, d)
        .filter((g) => g.kind === 'club')
        .map((g) => [g.key, g.locked]);
    // Not before its month: the January drop is hidden in December.
    expect(drops(FREE, IN_DECEMBER)).toEqual([['club:club_2026_12', true]]);
    expect(drops(FREE, new Date('2027-01-05T12:00:00Z'))).toEqual([
      ['club:club_2026_12', true],
      ['club:club_2027_01', true],
    ]);
    expect(drops(FREE, IN_MAY)).toEqual([]);
    // get_entitlements lists the drops a member owns; Pro alone unlocks none.
    expect(drops({ ...FREE, packs: ['club_2026_12'] }, IN_DECEMBER)).toEqual([
      ['club:club_2026_12', false],
    ]);
    expect(drops({ ...FREE, pro: true }, IN_DECEMBER)).toEqual([['club:club_2026_12', true]]);
    const kinds = pickerGroups(FREE, IN_DECEMBER).map((g) => g.kind);
    expect(kinds.indexOf('club')).toBeGreaterThan(kinds.lastIndexOf('pack'));
    expect(kinds.indexOf('season')).toBeGreaterThan(kinds.lastIndexOf('club'));
    expect(pickerGroups(FREE, IN_DECEMBER, false, 'ro').some((g) => g.kind === 'club')).toBe(false);
  });

  it('withoutClubPreviews drops locked Club groups only (BJ-367)', () => {
    const keys = (e: typeof FREE) =>
      withoutClubPreviews(pickerGroups(e, IN_DECEMBER))
        .filter((g) => g.kind === 'club')
        .map((g) => g.key);
    expect(keys(FREE)).toEqual([]);
    expect(keys({ ...FREE, packs: ['club_2026_12'] })).toEqual(['club:club_2026_12']);
    const all = pickerGroups(FREE, IN_DECEMBER);
    expect(withoutClubPreviews(all)).toHaveLength(all.length - 1);
  });

  it('the Paket filter includes the Club drops', () => {
    const keys = filterGroups(pickerGroups(FREE, IN_DECEMBER), '', 'packs').map((g) => g.kind);
    expect(new Set(keys)).toEqual(new Set(['pack', 'club']));
  });

  it("titles a season with its country's holiday name in another country's UI language (BJ-459)", () => {
    const title = (lang: 'pl' | 'cs' | 'sv', key: string, ui: 'ro' | 'sv' | 'en') =>
      labelText(
        pickerGroups(FREE, IN_DECEMBER, false, lang).find((g) => g.key === key)?.title ?? {
          en: '',
        },
        ui,
      );
    expect(title('pl', 'season:pl_wigilia', 'ro')).toBe('Wigilia');
    expect(title('cs', 'season:cs_vanoce', 'sv')).toBe('Vánoce');
    expect(title('sv', 'season:sasong_jul', 'en')).toBe('Christmas');
  });

  it('opens a seasonal set in its window, and always for Pro', () => {
    const jul = (e: typeof FREE, d: Date) =>
      pickerGroups(e, d).find((g) => g.key === 'season:sasong_jul');
    expect(jul(FREE, IN_DECEMBER)?.locked).toBe(false);
    expect(jul(FREE, IN_MAY)?.locked).toBe(true);
    expect(jul({ ...FREE, pro: true }, IN_MAY)?.locked).toBe(false);
    expect(jul(FREE, IN_MAY)?.window).toEqual({ from: '1/12', to: '31/12' });
  });
});

describe('filterGroups', () => {
  const groups = pickerGroups(FREE, IN_DECEMBER);

  it('returns everything for an empty query and no filter', () => {
    expect(filterGroups(groups, '  ', null)).toEqual(groups);
  });

  it('filters by theme, packs and seasons', () => {
    expect(filterGroups(groups, '', 'natur').map((g) => g.key)).toEqual(['theme:natur']);
    expect(
      filterGroups(groups, '', 'packs').every((g) => g.kind === 'pack' || g.kind === 'club'),
    ).toBe(true);
    expect(filterGroups(groups, '', 'seasons').every((g) => g.kind === 'season')).toBe(true);
  });

  it('searches case-insensitively in both languages and drops empty groups', () => {
    const hits = filterGroups(groups, 'FÅGEL', null).flatMap((g) => g.items.map((i) => i.id));
    expect(hits).toContain('natur.fagel');
    const en = filterGroups(groups, 'bird', null).flatMap((g) => g.items.map((i) => i.id));
    expect(en).toContain('natur.fagel');
    expect(filterGroups(groups, 'zzzz', null)).toEqual([]);
  });

  it('keeps å, ä and ö distinct (PRD §6.5)', () => {
    const ids = (q: string) =>
      filterGroups(groups, q, null).flatMap((g) => g.items.map((i) => i.id));
    expect(ids('sjö')).toContain('klassiker.flod-sjo');
    expect(ids('sjo')).not.toContain('klassiker.flod-sjo');
  });
});

describe('helpers', () => {
  it('maps an item to a room category with the room-language name', () => {
    const item = itemIndex(pickerGroups(FREE, IN_DECEMBER)).get('natur.fagel');
    expect(item && toRoomCategory(item)).toEqual({
      id: 'natur.fagel',
      name: 'Fågel',
      custom: false,
      dict: 'fagel',
    });
  });

  it('moves items within bounds only', () => {
    expect(moveBy(['a', 'b', 'c'], 0, 1)).toEqual(['b', 'a', 'c']);
    expect(moveBy(['a', 'b', 'c'], 2, -2)).toEqual(['c', 'a', 'b']);
    expect(moveBy(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
    expect(moveBy(['a', 'b'], 5, 1)).toEqual(['a', 'b']);
  });

  it('splits into rows of two', () => {
    expect(pairs([1, 2, 3])).toEqual([[1, 2], [3]]);
    expect(pairs([])).toEqual([]);
  });
});

describe('shuffleSelection (Slumpa)', () => {
  it('keeps the current size and the custom categories', () => {
    const selected = [...DEFAULT_CATEGORIES.slice(0, 4), custom('Saker i en ryggsäck')];
    const next = shuffleSelection(selected, seeded(1));
    expect(next).toHaveLength(5);
    expect(next.at(-1)).toEqual(custom('Saker i en ryggsäck'));
    expect(
      next.filter((c) => !c.custom).every((c) => /^(klassiker|sverige)\./.test(c.id ?? '')),
    ).toBe(true);
    expect(new Set(next.map((c) => c.id)).size).toBe(5);
  });

  it('picks 8 when fewer than 3 are selected', () => {
    expect(shuffleSelection([], seeded(2))).toHaveLength(8);
    expect(shuffleSelection([custom('Egen')], seeded(3))).toHaveLength(8);
  });

  it('never exceeds 15 and is reproducible with the same seed', () => {
    const many = Array.from({ length: 15 }, (_, i) => custom(`Egen ${i}`));
    expect(shuffleSelection(many, seeded(4))).toEqual(many);
    expect(shuffleSelection(DEFAULT_CATEGORIES, seeded(5))).toEqual(
      shuffleSelection(DEFAULT_CATEGORIES, seeded(5)),
    );
  });
});
