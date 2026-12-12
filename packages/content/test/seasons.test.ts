import {
  DICTIONARY_TYPES,
  activeSeasonalSets,
  containsProfanity,
  getCategoryLibrary,
  getPacks,
  getSeasonalSet,
  getSeasonalSets,
  isSeasonActive,
  isSeasonalAvailable,
  stockholmDate,
  stockholmOffsetMinutes,
  labelIn,
  localDate,
  dictionaryTypes,
  seasonName,
} from '../src';
import type { ContentLang, SeasonalSet } from '../src';

const sets = getSeasonalSets('sv');

function set(id: string): SeasonalSet {
  const s = getSeasonalSet('sv', id);
  if (!s) throw new Error(`missing set ${id}`);
  return s;
}

const mello = set('sasong_mello');
const midsommar = set('sasong_midsommar');
const jul = set('sasong_jul');

/** A UTC instant. */
const at = (iso: string): Date => new Date(iso);

describe('seasonal sets data (BJ-206)', () => {
  it('has the three OQ-24 seasons with Stockholm date windows', () => {
    expect(sets.map((s) => [s.id, s.window])).toEqual([
      ['sasong_mello', { from: { month: 2, day: 1 }, to: { month: 3, day: 31 } }],
      ['sasong_midsommar', { from: { month: 6, day: 1 }, to: { month: 6, day: 30 } }],
      ['sasong_jul', { from: { month: 12, day: 1 }, to: { month: 12, day: 31 } }],
    ]);
  });

  it('marks Melodifestivalen as the one season without folk ornaments (AC4)', () => {
    expect(sets.map((s) => [s.id, s.folkOrnaments])).toEqual([
      ['sasong_mello', false],
      ['sasong_midsommar', true],
      ['sasong_jul', true],
    ]);
  });

  it('uses ids that do not collide with packs and category ids <setId>.<slug>', () => {
    const packIds = new Set(getPacks('sv').map((p) => p.id));
    for (const s of sets) {
      expect(s.id).toMatch(/^[a-z0-9_]+$/);
      expect(packIds.has(s.id)).toBe(false);
      expect(s.categories.length).toBeGreaterThanOrEqual(8);
      expect(s.categories.length).toBeLessThanOrEqual(12);
      for (const c of s.categories) {
        expect(c.id).toMatch(new RegExp(`^${s.id}\\.[a-z0-9]+(?:-[a-z0-9]+)*$`));
        expect(c.set).toBe(s.id);
        if (c.dict !== null) expect(DICTIONARY_TYPES).toContain(c.dict);
      }
    }
  });

  it('has clean names and descriptions in sv and en, unique across all categories', () => {
    for (const lang of ['sv', 'en'] as const) {
      const names = [
        ...getCategoryLibrary('sv').map((c) => labelIn(c.name, lang)),
        ...getPacks('sv').flatMap((p) => p.categories.map((c) => labelIn(c.name, lang))),
        ...sets.flatMap((s) => s.categories.map((c) => labelIn(c.name, lang))),
      ];
      const lower = names.map((n) => n.toLocaleLowerCase(lang));
      expect(lower.filter((n, i) => lower.indexOf(n) !== i)).toEqual([]);
      for (const s of sets) {
        expect(labelIn(s.name, lang).length).toBeGreaterThan(2);
        expect(labelIn(s.description, lang).length).toBeGreaterThan(20);
        expect(labelIn(s.description, lang).length).toBeLessThanOrEqual(120);
        expect(containsProfanity(labelIn(s.name, lang), 'sv')).toBe(false);
        expect(containsProfanity(labelIn(s.description, lang), 'sv')).toBe(false);
        for (const c of s.categories) {
          expect(labelIn(c.name, lang).length).toBeGreaterThanOrEqual(2);
          expect(labelIn(c.name, lang).length).toBeLessThanOrEqual(30);
          expect(containsProfanity(labelIn(c.name, lang), 'sv')).toBe(false);
          expect(c.familySafe).toBe(true);
        }
      }
    }
  });

  it('returns undefined for unknown sets and is frozen', () => {
    expect(getSeasonalSet('sv', 'sasong_okand')).toBeUndefined();
    expect(Object.isFrozen(sets)).toBe(true);
    expect(Object.isFrozen(mello.window.from)).toBe(true);
  });
});

describe('Europe/Stockholm calendar', () => {
  it('uses CET (+60) in winter and CEST (+120) in summer', () => {
    expect(stockholmOffsetMinutes(at('2026-01-15T12:00:00Z'))).toBe(60);
    expect(stockholmOffsetMinutes(at('2026-07-15T12:00:00Z'))).toBe(120);
  });

  it('switches at 01:00 UTC on the last Sunday of March and October', () => {
    // 2026: 29 March and 25 October.
    expect(stockholmOffsetMinutes(at('2026-03-29T00:59:59Z'))).toBe(60);
    expect(stockholmOffsetMinutes(at('2026-03-29T01:00:00Z'))).toBe(120);
    expect(stockholmOffsetMinutes(at('2026-10-25T00:59:59Z'))).toBe(120);
    expect(stockholmOffsetMinutes(at('2026-10-25T01:00:00Z'))).toBe(60);
    // 2027: 28 March and 31 October (a month whose last day is a Sunday).
    expect(stockholmOffsetMinutes(at('2027-03-28T01:00:00Z'))).toBe(120);
    expect(stockholmOffsetMinutes(at('2027-10-31T00:59:59Z'))).toBe(120);
    expect(stockholmOffsetMinutes(at('2027-10-31T01:00:00Z'))).toBe(60);
  });

  it('gives the local calendar date', () => {
    expect(stockholmDate(at('2026-12-31T22:59:59Z'))).toEqual({ year: 2026, month: 12, day: 31 });
    expect(stockholmDate(at('2026-12-31T23:00:00Z'))).toEqual({ year: 2027, month: 1, day: 1 });
    expect(stockholmDate(at('2026-06-30T21:59:59Z'))).toEqual({ year: 2026, month: 6, day: 30 });
    expect(stockholmDate(at('2026-06-30T22:00:00Z'))).toEqual({ year: 2026, month: 7, day: 1 });
  });

  it('agrees with the ICU time zone database hour by hour over 2025–2028', () => {
    const fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Stockholm',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    for (let t = Date.UTC(2025, 0, 1); t < Date.UTC(2029, 0, 1); t += 3_600_000) {
      const d = new Date(t);
      const { year, month, day } = stockholmDate(d);
      const ours = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      if (ours !== fmt.format(d))
        throw new Error(`${d.toISOString()}: ${ours} != ${fmt.format(d)}`);
    }
  });
});

describe('isSeasonActive (AC1, AC3: 23:59/00:00 Stockholm, incl. DST)', () => {
  it.each([
    // Melodifestivalen 1 Feb–31 Mar. 1 Feb is CET; 31 Mar 2026 is after the DST switch (CEST).
    ['mello: 31 Jan 23:59 CET', mello, '2026-01-31T22:59:59Z', false],
    ['mello: 1 Feb 00:00 CET', mello, '2026-01-31T23:00:00Z', true],
    ['mello: 29 Mar, DST switch day', mello, '2026-03-29T01:30:00Z', true],
    ['mello: 31 Mar 23:59 CEST', mello, '2026-03-31T21:59:59Z', true],
    ['mello: 1 Apr 00:00 CEST', mello, '2026-03-31T22:00:00Z', false],
    // Midsommar 1–30 Jun, all CEST.
    ['midsommar: 31 May 23:59 CEST', midsommar, '2026-05-31T21:59:59Z', false],
    ['midsommar: 1 Jun 00:00 CEST', midsommar, '2026-05-31T22:00:00Z', true],
    ['midsommar: 30 Jun 23:59 CEST', midsommar, '2026-06-30T21:59:59Z', true],
    ['midsommar: 1 Jul 00:00 CEST', midsommar, '2026-06-30T22:00:00Z', false],
    // Jul 1–31 Dec, all CET, ends at the turn of the year.
    ['jul: 30 Nov 23:59 CET', jul, '2026-11-30T22:59:59Z', false],
    ['jul: 1 Dec 00:00 CET', jul, '2026-11-30T23:00:00Z', true],
    ['jul: 31 Dec 23:59 CET', jul, '2026-12-31T22:59:59Z', true],
    ['jul: 1 Jan 00:00 CET', jul, '2026-12-31T23:00:00Z', false],
    ['jul: midsummer', jul, '2026-06-19T12:00:00Z', false],
  ] as const)('%s', (_name, s, iso, expected) => {
    expect(isSeasonActive(s, at(iso))).toBe(expected);
  });

  it('handles a window that wraps over the new year', () => {
    const winter: SeasonalSet = {
      ...jul,
      window: { from: { month: 12, day: 20 }, to: { month: 1, day: 6 } },
    };
    expect(isSeasonActive(winter, at('2026-12-19T22:59:59Z'))).toBe(false);
    expect(isSeasonActive(winter, at('2026-12-19T23:00:00Z'))).toBe(true);
    expect(isSeasonActive(winter, at('2027-01-03T12:00:00Z'))).toBe(true);
    expect(isSeasonActive(winter, at('2027-01-06T22:59:59Z'))).toBe(true);
    expect(isSeasonActive(winter, at('2027-01-06T23:00:00Z'))).toBe(false);
  });
});

describe('isSeasonalAvailable (AC2: in season, or permanently for Pro)', () => {
  it('is free for everyone in season', () => {
    expect(isSeasonalAvailable(jul, at('2026-12-24T12:00:00Z'), { pro: false })).toBe(true);
  });

  it('is locked out of season without Pro', () => {
    expect(isSeasonalAvailable(jul, at('2026-07-01T12:00:00Z'), { pro: false })).toBe(false);
  });

  it('stays available for Pro all year (FR-121)', () => {
    expect(isSeasonalAvailable(jul, at('2026-07-01T12:00:00Z'), { pro: true })).toBe(true);
  });

  it('lists the sets active on a date', () => {
    expect(activeSeasonalSets('sv', at('2026-12-24T12:00:00Z')).map((s) => s.id)).toEqual([
      'sasong_jul',
    ]);
    expect(activeSeasonalSets('sv', at('2026-02-14T12:00:00Z')).map((s) => s.id)).toEqual([
      'sasong_mello',
    ]);
    expect(activeSeasonalSets('sv', at('2026-09-01T12:00:00Z'))).toEqual([]);
  });
});

describe('Romanian seasonal sets (BJ-357)', () => {
  const ro = getSeasonalSets('ro');
  const roSet = (id: string): SeasonalSet => {
    const s = getSeasonalSet('ro', id);
    if (!s) throw new Error(`missing set ${id}`);
    return s;
  };

  it('has Mărțișor, Paște, 1 Decembrie and Crăciun with Bucharest windows', () => {
    expect(ro.map((s) => [s.id, labelIn(s.name, 'ro'), s.window])).toEqual([
      ['sezon_martisor', 'Mărțișor', { from: { month: 3, day: 1 }, to: { month: 3, day: 31 } }],
      ['sezon_paste', 'Paște', { from: { month: 4, day: 1 }, to: { month: 5, day: 10 } }],
      [
        'sezon_1decembrie',
        '1 Decembrie',
        { from: { month: 11, day: 20 }, to: { month: 12, day: 5 } },
      ],
      ['sezon_craciun', 'Crăciun', { from: { month: 12, day: 6 }, to: { month: 1, day: 7 } }],
    ]);
    for (const s of ro) expect(s.lang).toBe('ro');
    for (const s of sets) expect(s.lang).toBe('sv');
  });

  it('has 8–12 clean categories with Romanian and English names, unique in the Romanian catalogue', () => {
    const svIds = new Set(sets.map((s) => s.id));
    for (const lang of ['ro', 'en'] as const) {
      const names = [
        ...getCategoryLibrary('ro').map((c) => labelIn(c.name, lang)),
        ...ro.flatMap((s) => s.categories.map((c) => labelIn(c.name, lang))),
      ];
      const lower = names.map((n) => n.toLocaleLowerCase(lang));
      expect(lower.filter((n, i) => lower.indexOf(n) !== i)).toEqual([]);
    }
    for (const s of ro) {
      expect(svIds.has(s.id)).toBe(false);
      expect(s.id).toMatch(/^[a-z0-9_]+$/);
      expect(s.categories.length).toBeGreaterThanOrEqual(8);
      expect(s.categories.length).toBeLessThanOrEqual(12);
      expect(s.name.ro).toBeDefined();
      expect(labelIn(s.description, 'ro').length).toBeGreaterThan(20);
      expect(labelIn(s.description, 'ro').length).toBeLessThanOrEqual(120);
      expect(containsProfanity(labelIn(s.description, 'ro'), 'ro')).toBe(false);
      for (const c of s.categories) {
        expect(c.id).toMatch(new RegExp(`^${s.id}\\.[a-z0-9]+(?:-[a-z0-9]+)*$`));
        expect(c.name.ro).toBeDefined();
        expect(labelIn(c.name, 'ro').length).toBeLessThanOrEqual(30);
        expect(containsProfanity(labelIn(c.name, 'ro'), 'ro')).toBe(false);
        if (c.dict !== null) expect(dictionaryTypes('ro')).toContain(c.dict);
      }
    }
  });

  it('follows the Bucharest calendar, one hour ahead of Stockholm all year', () => {
    const martisor = roSet('sezon_martisor');
    // 28 Feb 22:30 UTC = 23:30 Stockholm (still February), 00:30 Bucharest (1 March).
    expect(isSeasonActive(martisor, at('2026-02-28T22:30:00Z'))).toBe(true);
    expect(isSeasonActive(martisor, at('2026-02-28T21:59:59Z'))).toBe(false);
    expect(localDate(at('2026-06-30T21:00:00Z'), 'ro')).toEqual({ year: 2026, month: 7, day: 1 });
    expect(localDate(at('2026-06-30T21:00:00Z'), 'sv')).toEqual({ year: 2026, month: 6, day: 30 });
    const fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Bucharest',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    for (let t = Date.UTC(2025, 0, 1); t < Date.UTC(2029, 0, 1); t += 3_600_000) {
      const d = new Date(t);
      const { year, month, day } = localDate(d, 'ro');
      const ours = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      if (ours !== fmt.format(d))
        throw new Error(`${d.toISOString()}: ${ours} != ${fmt.format(d)}`);
    }
  });

  it("wraps Crăciun over the new year and lists only the country's sets", () => {
    const craciun = roSet('sezon_craciun');
    expect(isSeasonActive(craciun, at('2027-01-07T12:00:00Z'))).toBe(true);
    expect(isSeasonActive(craciun, at('2027-01-08T12:00:00Z'))).toBe(false);
    expect(activeSeasonalSets('ro', at('2026-12-24T12:00:00Z')).map((s) => s.id)).toEqual([
      'sezon_craciun',
    ]);
    expect(activeSeasonalSets('sv', at('2026-12-24T12:00:00Z')).map((s) => s.id)).toEqual([
      'sasong_jul',
    ]);
  });
});

describe('packs per country (BJ-357 AC2, OQ-70)', () => {
  it('Romania launches with no paid packs', () => {
    expect(getPacks('ro')).toEqual([]);
    expect(getPacks('sv').length).toBeGreaterThan(0);
  });
});

describe('seasonName (BJ-459)', () => {
  const set = (lang: ContentLang, id: string) =>
    getSeasonalSets(lang).find((s) => s.id === id) as SeasonalSet;

  it('is the holiday name of the set’s country in another country’s UI language', () => {
    expect(seasonName(set('pl', 'pl_wigilia'), 'ro')).toBe('Wigilia');
    expect(seasonName(set('cs', 'cs_vanoce'), 'sv')).toBe('Vánoce');
    expect(seasonName(set('el', 'el_christougenna'), 'ro')).toBe('Χριστούγεννα');
  });

  it('is the UI language’s own name when the set has one, English in an English UI', () => {
    expect(seasonName(set('ro', 'sezon_craciun'), 'ro')).toBe('Crăciun');
    expect(seasonName(set('sv', 'sasong_jul'), 'en')).toBe('Christmas');
  });
});
