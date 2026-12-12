// Greece (BJ-435): the Greek dictionaries and the Greek profanity list.
import { normalize } from '@bokstavsjakt/game-core';
import {
  LICENCE_ENTRIES,
  PROFANITY_LISTS,
  containsProfanity,
  defaultCategoryIds,
  dictionaryLicenceEntries,
  dictionaryTypes,
  getCategoryLibrary,
  getDictionary,
  getSeasonalSets,
  isKnownWord,
  labelIn,
  phraseText,
  QUICK_PHRASES,
  skeletons,
} from '../src';

const fold = (s: string): string => normalize(s, 'el');

describe('Greek dictionaries (BJ-435)', () => {
  it('ships the classic columns and the Greek-only lists', () => {
    expect(dictionaryTypes('el')).toEqual(
      expect.arrayContaining([
        'stad',
        'land',
        'djur',
        'vaxt',
        'fornamn',
        'yrke',
        'fagito',
        'ellinikos-topos',
        'nomos',
        'nisi',
      ]),
    );
    // No source for vehicles or mushrooms (OQ-233).
    expect(dictionaryTypes('el')).not.toContain('fordon');
    expect(dictionaryTypes('el')).not.toContain('svamp');
  });

  it('knows Greek answers with or without tonos, in capitals and with the article', () => {
    expect(isKnownWord('el', 'stad', 'Αθήνα')).toBe(true);
    expect(isKnownWord('el', 'stad', 'ΑΘΗΝΑ')).toBe(true);
    expect(isKnownWord('el', 'stad', 'η Αθηνα')).toBe(true);
    expect(isKnownWord('el', 'ellinikos-topos', 'Κομοτηνή')).toBe(true);
    expect(isKnownWord('el', 'land', 'Γαλλία')).toBe(true);
    expect(isKnownWord('el', 'fornamn', 'Γιώργος')).toBe(true);
    expect(isKnownWord('el', 'yrke', 'κομμώτρια')).toBe(true);
    expect(isKnownWord('el', 'nomos', 'Χαλκιδική')).toBe(true);
    // A Latin look-alike "Aθήνα" (Latin A) is not repaired (OQ-230).
    expect(isKnownWord('el', 'stad', 'Aθήνα')).toBe(false);
  });

  it('stores folded entries and keeps the original spellings for bots (displayForms)', () => {
    const stad = getDictionary('el', 'stad');
    for (const e of stad.entries.slice(0, 200)) expect(fold(e)).toBe(e);
    expect(stad.entries.some((e) => /[άέήίόύώς]/u.test(e))).toBe(false);
    expect(stad.display?.['αθηνα']).toBe('Αθήνα');
  });

  it('credits every source: ELSTAT, the EU, ESCO, Wikidata and Wiktionary', () => {
    const entries = dictionaryLicenceEntries('el');
    expect(entries).toHaveLength(dictionaryTypes('el').length);
    const byType = (t: string) => entries.find((e) => e.id === `dict.el.${t}`);
    // ELSTAT's own terms merge like CC BY; Wiktionary makes a bundle CC BY-SA.
    expect(byType('nomos')?.licence).toBe('CC-BY-4.0');
    expect(byType('ellinikos-topos')?.licence).toBe('LicenseRef-ELSTAT');
    expect(byType('fagito')?.licence).toBe('CC-BY-SA-4.0');
    expect(byType('fornamn')?.licence).toBe('CC0-1.0');
    expect(byType('stad')?.obligations).toMatch(/ELSTAT/);
    expect(LICENCE_ENTRIES.find((e) => e.id === 'dict.el.yrke')?.kind).toBe('dictionary');
    // The profanity list credits Wiktionary too.
    expect(LICENCE_ENTRIES.find((e) => e.id === 'content.profanity.el')?.obligations).toMatch(
      /Wiktionary.*el\.wiktionary\.org.*CC BY-SA 4\.0/s,
    );
  });
});

describe('Greek profanity list (BJ-435, OQ-234)', () => {
  const list = PROFANITY_LISTS.el;

  it('is Wiktionary data (CC BY-SA 4.0), whole words only, in skeleton form', () => {
    expect(list.meta.licence).toBe('CC-BY-SA-4.0');
    expect(list.meta.count).toBe(list.terms.length);
    expect(list.terms.length).toBeGreaterThan(50);
    for (const t of list.terms) {
      expect(t.mode).toBe('word');
      expect(skeletons(t.term)).toEqual([t.term]);
      expect(/^\p{Script=Greek}+$/u.test(t.term)).toBe(true);
    }
  });

  it('writes every term in the forms players type: with and without tonos, ς or σ (OQ-203)', () => {
    const terms = new Set(list.terms.map((t) => t.term));
    for (const { term } of list.terms) {
      const bare = term.normalize('NFD').replace(/[̀-ͯ]/gu, '').normalize('NFC');
      expect(terms.has(bare)).toBe(true);
      if (/[σς]$/u.test(term)) {
        expect(terms.has(term.replace(/[σς]$/u, 'σ'))).toBe(true);
        expect(terms.has(term.replace(/[σς]$/u, 'ς'))).toBe(true);
      }
    }
  });

  it('never blocks a word of a Greek dictionary', () => {
    const words = new Set(
      dictionaryTypes('el').flatMap((t) =>
        getDictionary('el', t).entries.flatMap((e) => e.split(' ')),
      ),
    );
    expect(list.terms.filter((t) => words.has(fold(t.term)))).toEqual([]);
  });

  it('applies to Greek text in any case, with or without tonos, next to the English list', () => {
    const sample = list.terms.find((t) => /[ά-ώ]/u.test(t.term) && /ς$/u.test(t.term));
    if (sample === undefined) throw new Error('no accented term ending in ς');
    const word = sample.term;
    expect(containsProfanity(word, 'el')).toBe(true);
    expect(containsProfanity(word.toLocaleUpperCase('el-GR'), 'el')).toBe(true);
    expect(containsProfanity(fold(word), 'el')).toBe(true);
    expect(containsProfanity(`ο ${word}!`, 'el')).toBe(true);
    expect(containsProfanity('Καλημέρα Αθήνα', 'el')).toBe(false);
    expect(containsProfanity('fuck', 'el')).toBe(true);
  });
});

describe('Greek category library and seasons (BJ-436)', () => {
  const library = getCategoryLibrary('el');

  it('starts with the columns of Όνομα, Ζώο, Φυτό, Πράγμα and has Φαγητό as the eighth', () => {
    expect(defaultCategoryIds('el')).toEqual([
      'klassiker.onoma',
      'klassiker.zoo',
      'klassiker.fyto',
      'klassiker.pragma',
      'klassiker.epaggelma',
      'klassiker.poli',
      'klassiker.chora',
      'klassiker.fagito',
    ]);
    expect(library.length).toBeGreaterThanOrEqual(60);
  });

  it('names every category in Greek with its accents and never in capitals', () => {
    for (const c of library) {
      const name = labelIn(c.name, 'el');
      expect(/\p{Script=Greek}/u.test(name)).toBe(true);
      expect(name).not.toBe(name.toLocaleUpperCase('el-GR'));
      // Words of more than one letter carry a tonos, as monotonic Greek writes them.
      for (const word of name.split(/[\s-]+/u)) {
        if (
          [...word].length > 1 &&
          !['και', 'ή', 'του', 'της', 'το', 'για', 'στο', 'στην', 'που', 'δεν', 'από'].includes(
            word.toLocaleLowerCase('el-GR'),
          )
        ) {
          expect([word, /[άέήίόύώΆΈΉΊΌΎΏΐΰ]/u.test(word)]).toEqual([word, true]);
        }
      }
    }
  });

  it('keeps every name, seasons included, within 2–30 characters (the server checks it)', () => {
    const names = [
      ...library.map((c) => labelIn(c.name, 'el')),
      ...getSeasonalSets('el').flatMap((s) => s.categories.map((c) => labelIn(c.name, 'el'))),
    ];
    expect(names.filter((n) => [...n].length < 2 || [...n].length > 30)).toEqual([]);
  });

  it('links the Greek dictionaries, Greek-only lists included', () => {
    const dicts = new Set(library.map((c) => c.dict).filter((d) => d !== null));
    for (const d of [
      'fornamn',
      'djur',
      'vaxt',
      'yrke',
      'stad',
      'land',
      'fagito',
      'nomos',
      'nisi',
    ]) {
      expect(dicts.has(d as never)).toBe(true);
    }
  });

  it('has the four Greek seasons with prefixed ids and the Orthodox Easter window', () => {
    const seasons = getSeasonalSets('el');
    expect(seasons.map((s) => s.id)).toEqual([
      'el_25martiou',
      'el_pascha',
      'el_28oktovriou',
      'el_christougenna',
    ]);
  });
});

describe('Greek quick phrases (BJ-437)', () => {
  it('has a Greek text for every phrase, none of them blocked in a Greek room', () => {
    for (const p of QUICK_PHRASES) {
      const text = phraseText(p, 'el');
      expect(text).not.toBe(p.text.en);
      expect(/\p{Script=Greek}/u.test(text)).toBe(true);
      expect([...text].length).toBeLessThanOrEqual(40);
      expect([text, containsProfanity(text, 'el')]).toEqual([text, false]);
    }
  });

  it('allows "βιάσου" (hurry up), a word of the vulgar category, with or without tonos', () => {
    expect(containsProfanity('Βιάσου!', 'el')).toBe(false);
    expect(containsProfanity('ΒΙΑΣΟΥ', 'el')).toBe(false);
    expect(containsProfanity('μαλάκας', 'el')).toBe(true);
  });
});
