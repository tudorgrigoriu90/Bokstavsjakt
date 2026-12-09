import {
  ALL_PACKS_PRODUCT_ID,
  DICTIONARY_TYPES,
  PRO_PRODUCT_ID,
  containsProfanity,
  getCategory,
  getCategoryLibrary,
  getPack,
  getPacks,
  ownsPack,
  packOfCategory,
  packProductId,
  labelIn,
} from '../src';

const packs = getPacks('sv');

describe('pack catalogue (BJ-205)', () => {
  it('has the six PRD packs with store product ids', () => {
    expect(packs.map((p) => [p.id, p.productId, p.name.sv])).toEqual([
      ['melodifestivalen', 'pack_melodifestivalen', 'Melodifestivalen'],
      ['sport_i_sverige', 'pack_sport_i_sverige', 'Sport i Sverige'],
      ['mat_och_fika', 'pack_mat_och_fika', 'Svensk mat & fika'],
      ['landskap_och_kommuner', 'pack_landskap_och_kommuner', 'Landskap & kommuner'],
      ['film_och_tv', 'pack_film_och_tv', 'Film & TV'],
      ['jul_och_midsommar', 'pack_jul_och_midsommar', 'Jul & midsommar'],
    ]);
    expect(PRO_PRODUCT_ID).toBe('pro');
    expect(ALL_PACKS_PRODUCT_ID).toBe('all_packs');
    for (const p of packs) {
      expect(p.id).toMatch(/^[a-z0-9_]+$/); // public.packs.id check constraint
      expect(p.productId).toBe(packProductId(p.id));
    }
  });

  it('gives each pack 8–15 categories with ids <packId>.<slug>', () => {
    for (const p of packs) {
      expect(p.categories.length).toBeGreaterThanOrEqual(8);
      expect(p.categories.length).toBeLessThanOrEqual(15);
      for (const c of p.categories) {
        expect(c.id).toMatch(new RegExp(`^${p.id}\\.[a-z0-9]+(?:-[a-z0-9]+)*$`));
        expect(c.pack).toBe(p.id);
      }
    }
  });

  it('has descriptions and names in sv and en', () => {
    for (const p of packs) {
      for (const lang of ['sv', 'en'] as const) {
        expect(labelIn(p.name, lang).length).toBeGreaterThan(2);
        expect(labelIn(p.description, lang).length).toBeGreaterThan(20);
        expect(labelIn(p.description, lang).length).toBeLessThanOrEqual(120);
      }
    }
  });

  it('has category names of 2–30 chars, clean, unique across library and packs', () => {
    for (const lang of ['sv', 'en'] as const) {
      const names = [
        ...getCategoryLibrary('sv').map((c) => labelIn(c.name, lang)),
        ...packs.flatMap((p) => p.categories.map((c) => labelIn(c.name, lang))),
      ];
      const keys = names.map((n) => n.toLocaleLowerCase(lang === 'sv' ? 'sv-SE' : 'en'));
      expect(new Set(keys).size).toBe(keys.length);
      for (const n of names) {
        expect([...n].length).toBeGreaterThanOrEqual(2);
        expect([...n].length).toBeLessThanOrEqual(30);
        expect(containsProfanity(n, 'sv')).toBe(false);
      }
    }
  });

  it('has unique category ids that do not clash with the library', () => {
    const ids = packs.flatMap((p) => p.categories.map((c) => c.id));
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(getCategory('sv', id)).toBeUndefined();
  });

  it('backs most pack categories with a dictionary (AC1, see OQ-40)', () => {
    const all = packs.flatMap((p) => p.categories);
    for (const c of all) if (c.dict !== null) expect(DICTIONARY_TYPES).toContain(c.dict);
    expect(all.filter((c) => c.dict !== null).length / all.length).toBeGreaterThan(0.45);
    for (const p of packs.filter((x) => x.id !== 'film_och_tv')) {
      expect(p.categories.some((c) => c.dict !== null)).toBe(true);
    }
  });
});

describe('lookups and ownership', () => {
  it('finds packs and the pack of a category', () => {
    expect(getPack('sv', 'melodifestivalen')?.categories[0]?.id).toBe('melodifestivalen.artist');
    expect(getPack('sv', 'nope')).toBeUndefined();
    expect(packOfCategory('sv', 'melodifestivalen.artist')?.id).toBe('melodifestivalen');
    expect(packOfCategory('sv', 'melodifestivalen.nope')).toBeUndefined();
    expect(packOfCategory('sv', 'klassiker.stad')).toBeUndefined();
    expect(packOfCategory('sv', 'nodot')).toBeUndefined();
    expect(packOfCategory('sv', '.x')).toBeUndefined();
  });

  it('owns a pack through the pack itself or Alla paket, never through Pro', () => {
    expect(ownsPack('film_och_tv', { packs: ['film_och_tv'], allPacks: false })).toBe(true);
    expect(ownsPack('film_och_tv', { packs: [], allPacks: true })).toBe(true);
    expect(ownsPack('film_och_tv', { packs: ['melodifestivalen'], allPacks: false })).toBe(false);
    expect(ownsPack('film_och_tv', { packs: [PRO_PRODUCT_ID], allPacks: false })).toBe(false);
  });
});
