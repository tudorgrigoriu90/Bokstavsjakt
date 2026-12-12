/**
 * BJ-425: app code never names a country or an app language by its code. It reads the registry
 * (`src/countries`, `src/i18n/languages`), so a new country adds files and edits no screen. Tests,
 * the text files `i18n/<code>.ts` and the generated index are exempt.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

import { COUNTRIES } from '@bokstavsjakt/game-core';

const APP = join(__dirname, '..', '..');
const ROOTS = ['src', 'app'].map((dir) => join(APP, dir));

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/u.test(name) ? [path] : [];
  });
}

const exempt = (file: string): boolean =>
  /\.test\.tsx?$/u.test(file) ||
  /^src\/i18n\/([a-z]{2}|languages\.gen)\.ts$/u.test(file) ||
  file.startsWith('src/test/');

/** The codes of the registry and of the app languages, quoted as in code. */
const codes = [...new Set([...COUNTRIES.flatMap((c) => [c.code, c.uiLanguage]), 'en'])];
const literal = new RegExp(`(['"])(${codes.join('|')})\\1`, 'u');

describe('no country code in app code (BJ-425)', () => {
  const files = ROOTS.flatMap(sources)
    .map((path) => ({ path, file: relative(APP, path).split(sep).join('/') }))
    .filter(({ file }) => !exempt(file));

  it('scans the app', () => {
    expect(files.length).toBeGreaterThan(100);
    expect(files.map((f) => f.file)).toContain('src/stores/settings.ts');
  });

  it('finds no quoted country or language code', () => {
    const found = files.flatMap(({ path, file }) =>
      readFileSync(path, 'utf8')
        .split('\n')
        .flatMap((line, i) => (literal.test(line) ? [`${file}:${i + 1}: ${line.trim()}`] : [])),
    );
    expect(found).toEqual([]);
  });

  it('would catch one', () => {
    expect(literal.test("lang === 'ro'")).toBe(true);
    expect(literal.test('lang = "sv"')).toBe(true);
    expect(literal.test("locale: 'sv-SE'")).toBe(false);
  });
});
