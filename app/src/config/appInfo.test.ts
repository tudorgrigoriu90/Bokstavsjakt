import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import appJson from '../../app.json';
import { DEFAULT_CONTACT_EMAIL, getAppInfo, readAppInfo } from './appInfo';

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
    expect(info.privacyUrl('ro')).toBe('https://example.github.io/Bokstavsjakt/confidentialitate');
    expect(info.termsUrl('ro')).toBe('https://example.github.io/Bokstavsjakt/termeni');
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
    expect(info.contactEmail).toBe(DEFAULT_CONTACT_EMAIL);
    expect(info.privacyUrl('sv')).toBe('https://kubi.nytta-ai.se/integritet');
    expect(info.pagesHost).toBe('kubi.nytta-ai.se');
    const odd = readAppInfo({ extra: { pagesBaseUrl: 'http://insecure', contactEmail: 'nope' } });
    expect(odd.privacyUrl('en')).toMatch(/^https:\/\/.+\/privacy$/);
    expect(odd.contactEmail).toBe(DEFAULT_CONTACT_EMAIL);
  });

  it('reads the bundled app.json through expo-constants', () => {
    const info = getAppInfo();
    expect(info.privacyUrl('sv')).toBe('https://kubi.nytta-ai.se/integritet');
    expect(info.inviteUrl('ABC234')).toBe('https://kubi.nytta-ai.se/r/ABC234');
    expect(info.contactEmail).toContain('@');
  });
});

describe('support address (BJ-235): one config value', () => {
  const email = appJson.expo.extra.contactEmail;

  it('app.json holds it and the app reads it', () => {
    expect(email).toMatch(/^[^@\s]+@[^@\s]+\.[a-z]+$/);
    expect(readAppInfo({ extra: appJson.expo.extra }).contactEmail).toBe(email);
  });

  it('every GitHub Pages mailto link uses the same address', () => {
    const web = join(__dirname, '../../../web');
    const pages = readdirSync(web).filter((f) => f.endsWith('.html'));
    const found = new Set<string>();
    for (const page of pages) {
      for (const m of readFileSync(join(web, page), 'utf8').matchAll(/mailto:([^"?<\s]+)/g)) {
        found.add(m[1] ?? '');
      }
    }
    expect([...found]).toEqual([email]);
  });
});
