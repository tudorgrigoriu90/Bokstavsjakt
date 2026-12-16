import { exampleWords, searchUrl } from './examples';

describe('example words for a missed category (BJ-485)', () => {
  it('gives up to three real words from the word list that start with the letter', () => {
    const words = exampleWords('stad', 'K', 'sv');
    expect(words.length).toBeGreaterThan(0);
    expect(words.length).toBeLessThanOrEqual(3);
    for (const w of words) expect(w.startsWith('K')).toBe(true);
  });

  it('respects the country: Romanian words keep their letters', () => {
    const words = exampleWords('stad', 'B', 'ro');
    expect(words.length).toBe(3);
    for (const w of words) expect(w.charAt(0)).toBe('B');
  });

  it('gives nothing for a category without a word list or a letter without words', () => {
    expect(exampleWords(null, 'K', 'sv')).toEqual([]);
    expect(exampleWords('no-such-list', 'K', 'sv')).toEqual([]);
    expect(exampleWords('stad', 'Å', 'ro')).toEqual([]);
  });

  it('links a Google search for the word and the country language, SafeSearch on', () => {
    expect(searchUrl('Zarzăr', 'ro')).toBe(
      'https://www.google.com/search?q=Zarz%C4%83r%20rom%C3%A2n%C4%83&safe=active',
    );
    expect(searchUrl('Kiruna', 'sv')).toBe(
      'https://www.google.com/search?q=Kiruna%20svenska&safe=active',
    );
  });
});
