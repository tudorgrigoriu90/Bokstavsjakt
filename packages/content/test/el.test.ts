// Greece (BJ-435): the Greek dictionaries and the Greek profanity list.
import { normalize } from '@bokstavsjakt/game-core';
import {
  LICENCE_ENTRIES,
  PROFANITY_LISTS,
  containsProfanity,
  dictionaryLicenceEntries,
  dictionaryTypes,
  getDictionary,
  isKnownWord,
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
