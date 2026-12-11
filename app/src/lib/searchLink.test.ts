import { Linking, Platform } from 'react-native';

import { googleSearchUrl, openInNewTab } from './searchLink';

describe('googleSearchUrl (BJ-417)', () => {
  it('searches the category and the word in the room language', () => {
    expect(googleSearchUrl('Stad', 'Örebro', 'sv')).toBe(
      'https://www.google.com/search?q=Stad%20%C3%96rebro&hl=sv',
    );
    expect(googleSearchUrl('Meserie', 'oier', 'ro')).toBe(
      'https://www.google.com/search?q=Meserie%20oier&hl=ro',
    );
  });

  it('quotes nothing a player typed into the URL itself', () => {
    expect(googleSearchUrl('Djur', 'a&b=c#d', 'sv')).toBe(
      'https://www.google.com/search?q=Djur%20a%26b%3Dc%23d&hl=sv',
    );
  });
});

describe('openInNewTab (BJ-417)', () => {
  const realOS = Platform.OS;
  afterEach(() => {
    Platform.OS = realOS;
    jest.restoreAllMocks();
  });

  it('on the web always opens a new tab, without access to the game', () => {
    Platform.OS = 'web';
    const open = jest.fn();
    const g = globalThis as { open?: unknown };
    const before = g.open;
    g.open = open;
    openInNewTab('https://www.google.com/search?q=x');
    expect(open).toHaveBeenCalledWith(
      'https://www.google.com/search?q=x',
      '_blank',
      'noopener,noreferrer',
    );
    g.open = before;
  });

  it('on a phone hands the link to the browser', () => {
    Platform.OS = 'android';
    const spy = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    openInNewTab('https://www.google.com/search?q=x');
    expect(spy).toHaveBeenCalledWith('https://www.google.com/search?q=x');
  });
});
