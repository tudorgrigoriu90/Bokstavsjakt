import { CONTACT_EMAIL_PLACEHOLDER, getAppInfo, readAppInfo } from './appInfo';

describe('readAppInfo', () => {
  it('reads version, Android build and the pages base URL from the Expo config', () => {
    const info = readAppInfo({
      version: '1.2.3',
      android: { versionCode: 42 },
      extra: {
        pagesBaseUrl: 'https://example.github.io/Bokstavsjakt/',
        contactEmail: 'hej@example.se',
      },
    });
    expect(info.version).toBe('1.2.3');
    expect(info.build).toBe('42');
    expect(info.contactEmail).toBe('hej@example.se');
    expect(info.privacyUrl('sv')).toBe('https://example.github.io/Bokstavsjakt/integritet');
    expect(info.privacyUrl('en')).toBe('https://example.github.io/Bokstavsjakt/privacy');
    expect(info.inviteUrl('KX7P2M')).toBe('https://example.github.io/Bokstavsjakt/r/KX7P2M');
    expect(info.pagesHost).toBe('example.github.io');
    expect(info.termsUrl('sv')).toBe('https://example.github.io/Bokstavsjakt/villkor');
    expect(info.termsUrl('en')).toBe('https://example.github.io/Bokstavsjakt/terms');
  });

  it('falls back to the iOS build number, then to "dev"', () => {
    expect(readAppInfo({ version: '1.0.0', ios: { buildNumber: '7' } }).build).toBe('7');
    expect(readAppInfo({ version: '1.0.0' }).build).toBe('dev');
  });

  it('uses safe defaults when the config is missing or malformed', () => {
    const info = readAppInfo(null);
    expect(info.version).toBe('0.0.0');
    expect(info.contactEmail).toBe(CONTACT_EMAIL_PLACEHOLDER);
    expect(info.privacyUrl('sv')).toMatch(/^https:\/\/.+\/integritet$/);
    const odd = readAppInfo({ extra: { pagesBaseUrl: 'http://insecure', contactEmail: 'nope' } });
    expect(odd.privacyUrl('en')).toMatch(/^https:\/\/.+\/privacy$/);
    expect(odd.contactEmail).toBe(CONTACT_EMAIL_PLACEHOLDER);
  });

  it('reads the bundled app.json through expo-constants', () => {
    const info = getAppInfo();
    expect(info.privacyUrl('sv')).toMatch(/^https:\/\/.+\/integritet$/);
    expect(info.contactEmail).toContain('@');
  });
});
