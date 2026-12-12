import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  LICENCE_ENTRIES,
  PROFANITY_LISTS,
  containsProfanity,
  dictionaryTypes,
  getDictionary,
  isKnownWord,
  skeletons,
  termPattern,
} from '../src';

describe('Hungarian dictionaries (BJ-439)', () => {
  it.each([
    ['ungersk-ort', 'Budapest'],
    ['ungersk-ort', 'Győr'],
    ['ungersk-ort', 'gyor'],
    ['ungersk-ort', 'Hódmezővásárhely'],
    ['ungersk-ort', 'Ócsa'],
    ['stad', 'Debrecen'],
    ['stad', 'Bécs'],
    ['stad', 'Párizs'],
    ['varmegye', 'Pest'],
    ['varmegye', 'Bács-Kiskun vármegye'],
    ['varmegye', 'Zala megye'],
    ['land', 'Németország'],
    ['land', 'Ausztria'],
    ['huvudstad', 'Budapest'],
    ['huvudstad', 'Bécs'],
    ['vatten', 'Duna'],
    ['vatten', 'Tisza'],
    ['vatten', 'Balaton'],
    ['vatten', 'Zagyva'],
    ['pojknamn', 'László'],
    ['pojknamn', 'Bence'],
    ['flicknamn', 'Zsófia'],
    ['flicknamn', 'Hanna'],
    ['fornamn', 'Ödön'],
    ['fornamn', 'Réka'],
    ['djur', 'farkas'],
    ['djur', 'róka'],
    ['djur', 'gólya'],
    ['fagel', 'fehér gólya'],
    ['fisk', 'harcsa'],
    ['insekt', 'szarvasbogár'],
    ['vaxt', 'tölgy'],
    ['yrke', 'asztalos'],
    ['yrke', 'tanár'],
    ['yrke', 'ápoló'],
  ] as const)('%s knows %s', (dict, word) => {
    expect(isKnownWord('hu', dict, word)).toBe(true);
  });

  it('keeps boys’ and girls’ names apart, and both in the first names', () => {
    expect(isKnownWord('hu', 'pojknamn', 'Zsófia')).toBe(false);
    expect(isKnownWord('hu', 'flicknamn', 'László')).toBe(false);
    expect(getDictionary('hu', 'pojknamn').entries.length).toBeGreaterThan(1900);
    expect(getDictionary('hu', 'flicknamn').entries.length).toBeGreaterThan(2500);
    expect(getDictionary('hu', 'ungersk-ort').entries.length).toBeGreaterThan(3000);
  });

  it('ships no dictionary for a category with fewer than 40 good entries (OQ-244)', () => {
    for (const dict of dictionaryTypes('hu')) {
      expect([dict, getDictionary('hu', dict).entries.length >= 40]).toEqual([dict, true]);
    }
  });

  it('credits legislation as not protected by copyright', () => {
    const names = getDictionary('hu', 'pojknamn');
    expect(names.meta.licence).toBe('LicenseRef-HU-Legislation');
    const entry = LICENCE_ENTRIES.find((e) => e.licence === 'LicenseRef-HU-Legislation');
    expect(entry?.source).toMatch(/Szjt\. 1\. § \(4\)/);
  });
});

describe('Hungarian profanity list (BJ-439, OQ-247)', () => {
  const list = PROFANITY_LISTS.hu;
  const ldnoobw = readFileSync(join(__dirname, '..', 'profanity', 'hu.ldnoobw.txt'), 'utf8')
    .split('\n')
    .filter((l) => l.trim() !== '' && !l.startsWith('#'));

  // Ordinary words of Hungarian lists (Boer, dormouse, face, the village Szár) are not terms.
  const ordinary = ['búr', 'búrok', 'pele', 'pelék', 'pofa', 'szar'];

  it('has every other LDNOOBW term, with ö also written as o (the skeleton keeps ö, OQ-203)', () => {
    const terms = new Set(list.terms.map((t) => t.term));
    for (const word of ldnoobw.filter((w) => !ordinary.includes(w))) {
      expect(terms.has(skeletons(word)[0] as string)).toBe(true);
      expect(terms.has(skeletons(word.replace(/ö/gu, 'o'))[0] as string)).toBe(true);
    }
    expect(list.meta.licence).toBe('CC-BY-4.0');
    // CC BY: the licence screen credits LDNOOBW and says what was changed.
    const entry = LICENCE_ENTRIES.find((e) => e.id === 'content.profanity.hu');
    expect(entry?.obligations).toMatch(/^Credit: LDNOOBW .*CC BY 4\.0.*Changed:/);
  });

  it('uses a prefix only where it matches no entry of a Hungarian dictionary', () => {
    const tokens = new Set(
      dictionaryTypes('hu').flatMap((d) =>
        getDictionary('hu', d).entries.flatMap((e) => e.split(/[\s\-–/]+/u)),
      ),
    );
    for (const t of list.terms.filter((x) => x.mode === 'prefix')) {
      const pattern = new RegExp(termPattern(t.term, 'prefix'), 'u');
      expect([t.term, [...tokens].filter((tok) => pattern.test(tok))]).toEqual([t.term, []]);
    }
  });

  it('blocks obscenities in Hungarian rooms, with or without accents', () => {
    for (const text of ['kurva', 'kurvák', 'Csöcs', 'csocs', 'baszik', 'geci']) {
      expect([text, containsProfanity(text, 'hu')]).toEqual([text, true]);
    }
  });

  it('lets through dictionary words that look like a term (native review: OQ-247)', () => {
    for (const word of [...list.allow, ...ordinary, 'Szár', 'bürök', 'erdei pele']) {
      expect([word, containsProfanity(word, 'hu')]).toEqual([word, false]);
    }
    expect(containsProfanity('Szép napot', 'hu')).toBe(false);
  });
});
