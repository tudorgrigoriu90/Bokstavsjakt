// A profanity list built from recorded candidate lists (BJ-435, OQ-234).
import { parseProfanityList } from '@bokstavsjakt/content';
import { buildProfanityList, skeletonForms, singleWords } from '../src/profanity';

describe('skeletonForms', () => {
  it('writes a word as players type it: with and without marks, with ς or σ at the end', () => {
    expect(skeletonForms('Μαλάκας', 'el-GR')).toEqual(['μαλάκας', 'μαλάκασ', 'μαλακας', 'μαλακασ']);
    expect(skeletonForms('κότα', 'el-GR')).toEqual(['κότα', 'κοτα']);
    expect(skeletonForms('ροδιά', 'el-GR')).toEqual(['ροδιά', 'ροδια']);
    expect(skeletonForms('γαμώ', 'el-GR')).toEqual(['γαμώ', 'γαμω']);
    expect(skeletonForms('ψωλή', 'el-GR')).toEqual(['ψωλή', 'ψωλη']);
  });
});

describe('singleWords', () => {
  it('keeps one-word candidates in the script, once each, in the order given', () => {
    const text = '# header\nκαριόλα\nάντε γαμήσου\nπουτάνα\nκαριόλα\nσκατο-\nfuck\n';
    expect(singleWords(text, 'Greek')).toEqual(['καριόλα', 'πουτάνα']);
  });
});

describe('buildProfanityList', () => {
  const fold = (w: string) =>
    w
      .toLocaleLowerCase('el-GR')
      .normalize('NFD')
      .replace(/[̀-ͯ]/gu, '')
      .replace(/ς/gu, 'σ')
      .normalize('NFC');

  it('leaves out an everyday word the country allows and lists it as allowed', () => {
    const built = buildProfanityList({
      lang: 'el',
      locale: 'el-GR',
      candidates: ['βιάσου', 'καριόλα'],
      dictionaryWords: new Set(),
      fold,
      meta: {
        source: 'Wiktionary',
        licence: 'CC-BY-SA-4.0',
        url: 'https://el.wiktionary.org',
        retrieved: '2026-12-12',
      },
      policy: 'policy text',
      allow: ['Βιάσου'],
    });
    expect(built.allowed).toEqual(['βιάσου']);
    expect(built.kept).toEqual(['καριόλα']);
    expect(built.list.terms.map((t) => t.term)).toEqual(['καριολα', 'καριόλα']);
    expect(built.list.allow).toEqual(['βιάσου', 'βιασου']);
    expect(() => parseProfanityList(built.list)).not.toThrow();
  });

  it('drops a candidate that is a dictionary word and lists the rest as whole words', () => {
    const built = buildProfanityList({
      lang: 'el',
      locale: 'el-GR',
      candidates: ['καριόλα', 'αγελάδα', 'μαλάκας'],
      dictionaryWords: new Set(['αγελαδα']),
      fold,
      meta: {
        source: 'Wiktionary',
        licence: 'CC-BY-SA-4.0',
        url: 'https://el.wiktionary.org',
        retrieved: '2026-12-12',
      },
      policy: 'policy text',
    });
    expect(built.dropped).toEqual(['αγελάδα']);
    expect(built.kept).toEqual(['καριόλα', 'μαλάκας']);
    expect(built.list.terms.map((t) => t.term)).toEqual([
      // code-point order: ά (U+03AC) sorts before α (U+03B1), ό (U+03CC) after ο (U+03BF)
      'καριολα',
      'καριόλα',
      'μαλάκας',
      'μαλάκασ',
      'μαλακας',
      'μαλακασ',
    ]);
    expect(built.list.terms.every((t) => t.mode === 'word')).toBe(true);
    expect(built.list.meta.count).toBe(6);
    expect(built.list.allow).toEqual([]);
    expect(built.list.policy).toBe('policy text');
    // The file is valid for the content package (skeleton form, count).
    expect(parseProfanityList(built.list).terms).toHaveLength(6);
  });
});
