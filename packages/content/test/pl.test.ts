// Poland (BJ-427): the dictionaries, their licences and the profanity list.
import {
  LICENCES,
  containsProfanity,
  dictionaryTypes,
  getDictionary,
  isKnownWord,
  licenceLabel,
  type DictionaryType,
} from '../src';

describe('Polish dictionaries (BJ-427)', () => {
  it('ship the classic types plus Polish cities, voivodeships and rivers', () => {
    expect(dictionaryTypes('pl')).toEqual(
      expect.arrayContaining([
        'stad',
        'polsk-ort',
        'wojewodztwo',
        'land',
        'huvudstad',
        'rzeka',
        'djur',
        'vaxt',
        'fornamn',
        'yrke',
      ]),
    );
    // Not built for Poland: no source with 40 good entries (OQ-214).
    for (const dict of ['fordon', 'trad', 'blomma', 'krydda', 'vatten']) {
      expect(dictionaryTypes('pl')).not.toContain(dict);
    }
    expect(dictionaryTypes('sv')).not.toContain('wojewodztwo');
  });

  it.each<[DictionaryType, string, boolean]>([
    ['stad', 'Kraków', true],
    ['stad', 'krakow', true],
    ['stad', 'Łódź', true],
    ['stad', 'Londyn', true],
    ['stad', 'Paryż', true],
    ['stad', 'Abu Zabi', true],
    ['polsk-ort', 'Bielsko-Biała', true],
    ['polsk-ort', 'Londyn', false],
    ['wojewodztwo', 'Małopolskie', true],
    ['wojewodztwo', 'Śląskie', true],
    ['land', 'Polska', true],
    ['land', 'Niemcy', true],
    ['land', 'Wyspy Świętego Tomasza i Książęca', true],
    ['huvudstad', 'Warszawa', true],
    ['huvudstad', 'La Paz', true],
    ['huvudstad', 'Sucre', true],
    ['rzeka', 'Wisła', true],
    ['rzeka', 'Odra', true],
    ['rzeka', 'Amazonka', true],
    ['djur', 'Żyrafa', true],
    ['djur', 'Lew', true],
    ['djur', 'Karp', true],
    ['fagel', 'Bocian biały', true],
    ['fisk', 'Sandacz', true],
    ['insekt', 'Biedronka', true],
    ['frukt', 'Jabłko', true],
    ['gronsak', 'Ogórek', true],
    ['dryck', 'Herbata', true],
    ['klader', 'Spodnie', true],
    ['kroppsdel', 'Łokieć', true],
    ['instrument', 'Akordeon', true],
    ['farg', 'Czerwony', true],
    ['fornamn', 'Zofia', true],
    ['fornamn', 'Jan', true],
    ['yrke', 'Lekarz', true],
    ['yrke', 'Nauczyciel', true],
    ['yrke', 'Księgowy', true],
  ])('%s knows %s: %s', (dict, answer, known) => {
    expect(isKnownWord('pl', dict, answer)).toBe(known);
  });

  it('credit their sources: official licences for the registers, CC BY-SA where Wiktionary or KSNG feed in', () => {
    expect(getDictionary('pl', 'polsk-ort').meta.licence).toBe('LicenseRef-GUS-TERYT');
    expect(getDictionary('pl', 'wojewodztwo').meta.licence).toBe('LicenseRef-GUS-TERYT');
    expect(getDictionary('pl', 'rzeka').meta.licence).toBe('LicenseRef-GUGiK-PRNG');
    expect(getDictionary('pl', 'land').meta.licence).toBe('CC-BY-SA-4.0');
    expect(getDictionary('pl', 'fornamn').meta.licence).toBe('CC0-1.0');
    expect(getDictionary('pl', 'yrke').meta.licence).toBe('CC-BY-SA-4.0');
    expect(getDictionary('pl', 'yrke').meta.source).toContain('ESCO');
    expect(licenceLabel('LicenseRef-GUGiK-PRNG', LICENCES)).toContain('GUGiK');
    expect(LICENCES.definition('LicenseRef-PL-Legislation')?.mergesLike).toBe('CC0-1.0');
  });
});

describe('Polish profanity list (BJ-427, OQ-216)', () => {
  it.each(['kurwa', 'Wkurwiony', 'zajebisty', 'spierdalaj', 'chuj', 'pizda', 'cipa', 'skurwysyn'])(
    'blocks %s',
    (word) => {
      expect(containsProfanity(word, 'pl')).toBe(true);
    },
  );

  it.each(['dupa', 'suka', 'pedał', 'cioteczna', 'Ciprian', 'Jebramki', 'Kurów', 'Pieprz'])(
    'lets %s through',
    (word) => {
      expect(containsProfanity(word, 'pl')).toBe(false);
    },
  );
});
