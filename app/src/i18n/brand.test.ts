import { SHARE_TITLE } from '@bokstavsjakt/game-core';

import appJson from '../../app.json';
import { ANDROID_PACKAGE, APP_NAME, PLAY_STORE_URL } from '../config/brand';
import { en } from './en';
import { ro } from './ro';
import { sv } from './sv';

/** Every leaf string of a dictionary. */
function strings(node: unknown): string[] {
  if (typeof node === 'string') return [node];
  return Object.values(node as Record<string, unknown>).flatMap(strings);
}

/**
 * BJ-338 (OQ-62): the app is called Kubi. Internal ids (package id, URL scheme, npm scope, repo,
 * Pages path) wait for the trademark check, but no user-visible text may say the old name.
 */
describe('brand name (BJ-338)', () => {
  it.each([
    ['sv', sv],
    ['en', en],
    ['ro', ro],
  ])('no %s string mentions the old name', (_lang, dict) => {
    const offenders = strings(dict).filter((s) => /bokstavsjakt/i.test(s));
    expect(offenders).toEqual([]);
  });

  it('the display name, brand constant and share title say Kubi', () => {
    expect(appJson.expo.name).toBe('Kubi');
    expect(APP_NAME).toBe('Kubi');
    expect(SHARE_TITLE).toBe('Kubi');
    expect(sv.lobby.shareMessage).toContain('Spela Kubi med mig!');
  });

  it('uses the Kubi ids and still accepts the old scheme (OQ-62, OQ-98)', () => {
    expect(appJson.expo.slug).toBe('kubi');
    expect(appJson.expo.scheme).toEqual(['kubi', 'bokstavsjakt']);
    expect(appJson.expo.android.package).toBe('se.nyttaai.kubi');
    expect(appJson.expo.ios.bundleIdentifier).toBe('se.nyttaai.kubi');
    expect(ANDROID_PACKAGE).toBe(appJson.expo.android.package);
    expect(PLAY_STORE_URL).toBe('https://play.google.com/store/apps/details?id=se.nyttaai.kubi');
  });

  it('no native permission text mentions the old name', () => {
    expect(JSON.stringify(appJson.expo.plugins)).not.toMatch(/bokstavsjakt (använder|uses)/i);
  });
});
