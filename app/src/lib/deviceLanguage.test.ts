import { deviceLanguage } from './deviceLanguage';

describe('deviceLanguage (BJ-351)', () => {
  it('maps a phone locale to an offered UI language', () => {
    expect(deviceLanguage('ro-RO')).toBe('ro');
    expect(deviceLanguage('sv_SE')).toBe('sv');
    expect(deviceLanguage('RO')).toBe('ro');
  });

  it('returns null for languages the app does not offer (English is hidden)', () => {
    expect(deviceLanguage('en-US')).toBeNull();
    expect(deviceLanguage('de-DE')).toBeNull();
  });

  it("reads the phone's locale by default", () => {
    expect(() => deviceLanguage()).not.toThrow();
  });
});
