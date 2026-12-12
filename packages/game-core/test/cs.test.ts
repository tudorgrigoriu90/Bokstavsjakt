// BJ-430 · Czechia in the core rules: what the shared vectors (test-vectors/countries/cs.json)
// cannot express: the registry row itself, the Czech date and the share text.
import {
  buildShareText,
  defaultPool,
  formatShareDate,
  getLanguage,
  isSameAnswer,
  startsWithLetter,
} from '../src';

describe('Czechia (cs)', () => {
  const cs = getLanguage('cs');

  it('is in the registry with its flag, time zone and app language, hidden until BJ-433', () => {
    expect(cs).toMatchObject({
      code: 'cs',
      order: 4,
      flag: '🇨🇿',
      name: 'Česko',
      nameEn: 'Czechia',
      uiLanguage: 'cs',
      locale: 'cs-CZ',
      timeZone: 'Europe/Prague',
      utcOffsetMinutes: 60,
      firstLetterArticle: 'either',
    });
    expect(cs.names).toEqual({ sv: 'Tjeckien', ro: 'Cehia' });
  });

  it('draws 22 letters: A–Z without Q, W, X and Y (OQ-95 variant A)', () => {
    expect(defaultPool('cs').join('')).toBe('ABCDEFGHIJKLMNOPRSTUVZ');
    expect(cs.neverFold).toEqual([]);
  });

  it('folds every Czech letter with háček, čárka or kroužek', () => {
    const folds = Object.fromEntries([...'áčďéěíňóřšťúůýž'].map((l) => [l, cs.folding[l]]));
    expect(folds).toEqual({
      á: 'a',
      č: 'c',
      ď: 'd',
      é: 'e',
      ě: 'e',
      í: 'i',
      ň: 'n',
      ó: 'o',
      ř: 'r',
      š: 's',
      ť: 't',
      ú: 'u',
      ů: 'u',
      ý: 'y',
      ž: 'z',
    });
  });

  it('shows the folds of č, ř and ů as "diacritics are optional"', () => {
    expect(cs.diacriticsHint).toEqual([
      ['č', 'c'],
      ['ř', 'r'],
      ['ů', 'u'],
    ]);
  });

  it('writes the day with a full stop: "11. pro"', () => {
    expect(formatShareDate('2026-12-11', 'cs')).toBe('11. pro');
    expect(formatShareDate('2026-05-01', 'cs')).toBe('1. kvě');
    // Midnight in Prague is still the previous day in UTC.
    expect(formatShareDate(new Date('2026-12-31T23:30:00Z'), 'cs')).toBe('1. led');
  });

  it('prints the Czech date in the share text', () => {
    expect(buildShareText({ date: '2026-12-11', letter: 'Ž', points: [10, 5] }, 'cs')).toBe(
      'Kubi 11. pro · Ž · 15 p 🟩🟨',
    );
  });

  it('judges answers by the same rule as the vectors (Ch under C, folded háček)', () => {
    expect(startsWithLetter('Chrudim', 'C', 'cs')).toBe(true);
    expect(isSameAnswer('Řeka', 'reka', 'cs')).toBe(true);
  });
});
