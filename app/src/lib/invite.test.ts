import { codeFromInvite, filterCodeInput } from './invite';

describe('filterCodeInput', () => {
  it('upper-cases and removes spaces and dashes', () => {
    expect(filterCodeInput('kx7 p-2m')).toEqual({ code: 'KX7P2M', rejected: false });
  });

  it('drops look-alike characters and reports them', () => {
    expect(filterCodeInput('K0X1')).toEqual({ code: 'KX', rejected: true });
    expect(filterCodeInput('ol')).toEqual({ code: '', rejected: true });
    expect(filterCodeInput('ÅÄÖ')).toEqual({ code: '', rejected: true });
  });

  it('cuts to 6 characters', () => {
    expect(filterCodeInput('ABCDEFGH')).toEqual({ code: 'ABCDEF', rejected: false });
  });

  it('reduces a pasted link to its code', () => {
    expect(filterCodeInput('https://example.github.io/Bokstavsjakt/r/kx7p2m')).toEqual({
      code: 'KX7P2M',
      rejected: false,
    });
  });
});

describe('codeFromInvite', () => {
  it.each([
    ['KX7P2M', 'KX7P2M'],
    [' kx7p2m ', 'KX7P2M'],
    ['kubi://r/KX7P2M', 'KX7P2M'],
    ['bokstavsjakt://r/KX7P2M', 'KX7P2M'],
    ['https://kubi.nytta-ai.se/r/KX7P2M', 'KX7P2M'],
    ['https://tudorgrigoriu90.github.io/Bokstavsjakt/r/KX7P2M', 'KX7P2M'],
    ['https://tudorgrigoriu90.github.io/Bokstavsjakt/r/KX7P2M/', 'KX7P2M'],
    ['https://tudorgrigoriu90.github.io/Bokstavsjakt/r/?code=KX7P2M', 'KX7P2M'],
    ['https://x.se/r/KX7P2M?utm=1', 'KX7P2M'],
  ])('reads %s', (input, code) => {
    expect(codeFromInvite(input)).toBe(code);
  });

  it.each(['', 'hello', 'https://x.se/r/KX0P2M', 'https://x.se/about', 'https://x.se/r/%E0%A4%A'])(
    'rejects %s',
    (input) => {
      expect(codeFromInvite(input)).toBeNull();
    },
  );
});
