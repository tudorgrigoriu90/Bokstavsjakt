/**
 * The game country in the app's pure logic (BJ-358, OQ-69, OQ-70): Romanian rooms, solo practice
 * and "✓ Känt ord" use Romania's library, letters, word lists and profanity market.
 */
import { DEFAULT_CATEGORIES, type Category } from '@bokstavsjakt/game-core';

import { isKnownWord } from '@/dictionary/knownWord';
import { gameDate, stockholmDate } from '@/lib/time';
import { labelText } from '@/i18n';
import {
  defaultSoloCategoryIds,
  randomSoloLetter,
  resolveSoloCategories,
  scoreSolo,
  soloLetterPool,
} from '@/solo/solo';
import { useDailyDraft, isDraftFor } from '@/stores/dailyDraft';

import {
  filterGroups,
  pickerGroups,
  shuffleSelection,
  toRoomCategory,
} from '../categories/catalogue';
import { checkCustomName } from '../categories/customCategory';
import { gameShareText } from '../round/ShareButton';

const FREE = { pro: false, packs: [] as string[], allPacks: false };
const IN_DECEMBER = new Date('2026-12-04T12:00:00Z');
const custom = (name: string): Category => ({ id: null, name, custom: true, dict: null });

describe('the category picker in a Romanian room', () => {
  const groups = pickerGroups(FREE, IN_DECEMBER, false, 'ro');

  it("offers Romania's library and seasons, and no packs", () => {
    expect(groups.some((g) => g.kind === 'pack')).toBe(false);
    expect(groups.filter((g) => g.kind === 'season').map((g) => g.key)).toEqual([
      'season:sezon_martisor',
      'season:sezon_paste',
      'season:sezon_1decembrie',
      'season:sezon_craciun',
    ]);
    const country = groups.find((g) => g.key === 'theme:sverige');
    expect(country && labelText(country.title, 'ro')).toBe('România');
    expect(country && labelText(country.title, 'sv')).toBe('Rumänien');
    const swedish = pickerGroups(FREE, IN_DECEMBER).find((g) => g.key === 'theme:sverige');
    expect(swedish && labelText(swedish.title, 'sv')).toBe('Sverige');
  });

  it('finds categories without diacritics and stores the Romanian name', () => {
    const hits = filterGroups(groups, 'oras', null, 'ro').flatMap((g) => g.items);
    expect(hits.map((i) => i.id)).toContain('klassiker.oras');
    const oras = hits.find((i) => i.id === 'klassiker.oras');
    expect(oras && toRoomCategory(oras, 'ro')).toEqual({
      id: 'klassiker.oras',
      name: 'Oraș',
      custom: false,
      dict: 'stad',
    });
    expect(filterGroups(groups, 'county', null, 'ro').flatMap((g) => g.items)).toHaveLength(2);
  });

  it('shuffles Romanian categories', () => {
    const picked = shuffleSelection([custom('Ciorbe')], () => 0.5, 'ro');
    expect(picked).toHaveLength(8);
    const ids = new Set(groups.flatMap((g) => g.items.map((i) => i.id)));
    expect(picked.filter((c) => !c.custom).every((c) => c.id !== null && ids.has(c.id))).toBe(true);
  });

  it("checks custom names with Romania's rules", () => {
    expect(checkCustomName('Fag', [], groups, false, 'ro')).toMatchObject({ ok: true });
    expect(checkCustomName('Pizdă mare', [], groups, false, 'ro')).toEqual({
      ok: false,
      problem: 'profanity',
    });
    expect(checkCustomName('  JUDEȚ ', [], groups, false, 'ro')).toMatchObject({
      ok: false,
      problem: 'library',
    });
    const sv = pickerGroups(FREE, IN_DECEMBER);
    expect(checkCustomName('Fag', [...DEFAULT_CATEGORIES], sv, false)).toEqual({
      ok: false,
      problem: 'profanity',
    });
  });
});

describe('Romanian word lists and letters', () => {
  it('knows Romanian words with or without diacritics, and only lists Romania has', () => {
    expect(isKnownWord('stad', 'Brașov', 'ro')).toBe(true);
    expect(isKnownWord('stad', 'BRASOV', 'ro')).toBe(true);
    expect(isKnownWord('stad', 'Brașov')).toBe(true); // a well-known world city in Swedish too (BJ-422)
    expect(isKnownWord('stad', 'Lățunaș', 'ro')).toBe(true);
    expect(isKnownWord('stad', 'Lățunaș')).toBe(false);
    expect(isKnownWord('svensk-ort', 'Rättvik', 'ro')).toBe(false);
    expect(isKnownWord('svensk-ort', 'Rättvik')).toBe(true);
  });

  it('practises solo in the game country', () => {
    expect(soloLetterPool('ro')).not.toContain('K');
    expect(soloLetterPool('ro')).toContain('Ș'.normalize('NFD')[0]);
    expect(soloLetterPool('ro')).toContain(randomSoloLetter(() => 0, 'ro'));
    expect(defaultSoloCategoryIds('ro')).toContain('klassiker.oras');
    // Swedish picks fall back to the Romanian defaults.
    const ro = resolveSoloCategories(defaultSoloCategoryIds('sv'), 'ro');
    expect(ro.map((c) => c.id)).toEqual(defaultSoloCategoryIds('ro'));
    const { rows, total } = scoreSolo('B', ro.slice(0, 2), ['Brașov', 'Bulgaria'], 'ro');
    expect(rows.map((r) => r.known)).toEqual([true, true]);
    expect(total).toBe(20);
  });

  it('writes the share date in the room language', () => {
    const ended = new Date('2026-12-01T12:00:00Z');
    expect(gameShareText([], null, 'me', ended, 'ro')).toMatch(/^Kubi 1 dec\.? · /u);
  });
});

describe("each country's day", () => {
  it('turns at midnight in Bucharest, an hour before Stockholm', () => {
    const at = new Date('2026-12-01T22:30:00Z');
    expect(gameDate(at, 'ro')).toBe('2026-12-02');
    expect(gameDate(at, 'sv')).toBe('2026-12-01');
    expect(stockholmDate(at)).toBe('2026-12-01');
  });

  it('keeps a daily draft per country', () => {
    const draft = useDailyDraft.getState().start('2026-12-02', 3, 0, 'ro');
    expect(draft.lang).toBe('ro');
    expect(isDraftFor(draft, '2026-12-02', 'ro')).toBe(true);
    expect(isDraftFor(draft, '2026-12-02', 'sv')).toBe(false);
    expect(isDraftFor({ ...draft, lang: undefined }, '2026-12-02', 'sv')).toBe(true);
    expect(useDailyDraft.getState().start('2026-12-02', 3, 5, 'ro')).toBe(draft);
    expect(useDailyDraft.getState().start('2026-12-02', 3, 5, 'sv')).not.toBe(draft);
    useDailyDraft.getState().clear();
  });
});
