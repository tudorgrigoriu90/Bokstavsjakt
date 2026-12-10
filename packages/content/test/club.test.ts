import {
  DICTIONARY_TYPES,
  containsProfanity,
  getCategory,
  getCategoryLibrary,
  getClubDrop,
  getClubDrops,
  getPacks,
  getSeasonalSets,
  isClubDropLive,
  labelIn,
  liveClubDrops,
} from '../src';

/** BJ-341 · The monthly Club drops: themed packs that go live on the 1st of their month. */
const drops = getClubDrops('sv');

describe('Club drops (BJ-341)', () => {
  it('has one drop per month, ids club_YYYY_MM, in month order', () => {
    expect(drops.map((d) => [d.id, d.month])).toEqual([
      ['club_2026_12', '2026-12'],
      ['club_2027_01', '2027-01'],
    ]);
    for (const d of drops) {
      expect(d.id).toBe(`club_${d.month.replace('-', '_')}`);
      expect(d.id).toMatch(/^[a-z0-9_]+$/u); // public.packs.id
    }
    expect(getClubDrops('ro')).toEqual([]);
  });

  it('gives each drop 8–15 categories with ids <dropId>.<slug>, names and descriptions', () => {
    for (const d of drops) {
      expect(d.categories.length).toBeGreaterThanOrEqual(8);
      expect(d.categories.length).toBeLessThanOrEqual(15);
      for (const c of d.categories) {
        expect(c.id).toMatch(new RegExp(`^${d.id}\\.[a-z0-9]+(?:-[a-z0-9]+)*$`, 'u'));
        expect(c.pack).toBe(d.id);
      }
      for (const lang of ['sv', 'en'] as const) {
        expect(labelIn(d.name, lang).length).toBeGreaterThan(2);
        expect(labelIn(d.description, lang).length).toBeGreaterThan(20);
        expect(labelIn(d.description, lang).length).toBeLessThanOrEqual(120);
      }
    }
  });

  it('passes the profanity filter and has unique names across all Swedish content (AC2)', () => {
    for (const lang of ['sv', 'en'] as const) {
      const names = [
        ...getCategoryLibrary('sv').map((c) => labelIn(c.name, lang)),
        ...getPacks('sv').flatMap((p) => p.categories.map((c) => labelIn(c.name, lang))),
        ...getSeasonalSets('sv').flatMap((s) => s.categories.map((c) => labelIn(c.name, lang))),
        ...drops.flatMap((d) => d.categories.map((c) => labelIn(c.name, lang))),
      ];
      const keys = names.map((n) => n.toLocaleLowerCase(lang === 'sv' ? 'sv-SE' : 'en'));
      expect(new Set(keys).size).toBe(keys.length);
      for (const d of drops) {
        for (const c of d.categories) {
          const n = labelIn(c.name, lang);
          expect([...n].length).toBeGreaterThanOrEqual(2);
          expect([...n].length).toBeLessThanOrEqual(30);
          expect(containsProfanity(n, 'sv')).toBe(false);
        }
        expect(containsProfanity(labelIn(d.name, lang), 'sv')).toBe(false);
        expect(containsProfanity(labelIn(d.description, lang), 'sv')).toBe(false);
      }
    }
  });

  it('backs most categories of every drop with a dictionary (AC2)', () => {
    for (const d of drops) {
      for (const c of d.categories) if (c.dict !== null) expect(DICTIONARY_TYPES).toContain(c.dict);
      expect(
        d.categories.filter((c) => c.dict !== null).length / d.categories.length,
      ).toBeGreaterThan(0.6);
      for (const c of d.categories) expect(getCategory('sv', c.id)).toBeUndefined();
    }
  });

  it('goes live at midnight on the 1st of its month, Swedish time (AC1)', () => {
    const jan = getClubDrop('sv', 'club_2027_01');
    expect(jan).toBeDefined();
    if (!jan) return;
    // 1 January 00:00 in Stockholm is 31 December 23:00 UTC.
    expect(isClubDropLive(jan, new Date('2026-12-31T22:59:59Z'))).toBe(false);
    expect(isClubDropLive(jan, new Date('2026-12-31T23:00:00Z'))).toBe(true);
    expect(isClubDropLive(jan, new Date('2027-06-01T12:00:00Z'))).toBe(true);
    expect(getClubDrop('sv', 'nope')).toBeUndefined();
    expect(liveClubDrops('sv', new Date('2026-11-30T12:00:00Z'))).toEqual([]);
    expect(liveClubDrops('sv', new Date('2026-12-10T12:00:00Z')).map((d) => d.id)).toEqual([
      'club_2026_12',
    ]);
    expect(liveClubDrops('sv', new Date('2027-01-02T12:00:00Z')).map((d) => d.id)).toEqual([
      'club_2026_12',
      'club_2027_01',
    ]);
  });
});
