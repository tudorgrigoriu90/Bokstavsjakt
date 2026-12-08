import { labelText, localeOf } from './label';

describe('labelText (BJ-351)', () => {
  it('uses the sv/en text as is', () => {
    expect(labelText({ sv: 'Djur', en: 'Animal' }, 'sv')).toBe('Djur');
    expect(labelText({ sv: 'Djur', en: 'Animal' }, 'en')).toBe('Animal');
  });

  it('uses the Romanian library name when one has the same English name', () => {
    expect(labelText({ sv: 'Land', en: 'Country' }, 'ro')).toBe('Țară');
    expect(labelText({ sv: 'Stad', en: ' city ' }, 'ro')).toBe('Oraș');
  });

  it('falls back to English for content without a Romanian name', () => {
    expect(labelText({ sv: 'Svensk ort', en: 'Swedish town xyz' }, 'ro')).toBe('Swedish town xyz');
  });

  it('never names Sweden "România" (the ro sverige theme is left out)', () => {
    expect(labelText({ sv: 'Sverige', en: 'Sweden' }, 'ro')).toBe('Sweden');
  });
});

describe('localeOf', () => {
  it('gives a date locale per UI language', () => {
    expect(localeOf('sv')).toBe('sv-SE');
    expect(localeOf('ro')).toBe('ro-RO');
    expect(localeOf('en')).toBe('en-GB');
  });
});
