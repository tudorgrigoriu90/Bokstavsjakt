// BJ-399 (audit OPS-16): the privacy policy, the terms and the store listings describe the same
// under-13 path: free-text chat and public rooms off, statistics and crash reports always off,
// only quick phrases from others.
// The words to look for are per language. English is here; a country brings its own in
// `under13/<code>.json` (BJ-425): lower-case words for its privacy page, terms page and listing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readCountries } from '../gen-countries.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (p) => readFileSync(`${root}${p}`, 'utf8').replace(/\s+/g, ' ');

const PAGES = {
  'web/privacy.html': [
    'free-text chat',
    'public rooms',
    'statistics',
    'crash reports',
    'quick phrases',
  ],
  'web/terms.html': [
    'free-text chat',
    'public rooms',
    'statistics',
    'crash reports',
    'quick phrases',
  ],
  'docs/PRIVACY.md': ['free chat', 'public rooms', 'analytics', 'crash reporting', 'quick phrases'],
};

// Every country that has legal pages or a listing must say which words describe the path there.
for (const { code, definition } of readCountries(root)) {
  const { web, store } = definition;
  if (!web && !store) continue;
  const wordsFile = `scripts/__tests__/under13/${code}.json`;
  if (!existsSync(`${root}${wordsFile}`)) {
    test(`${wordsFile} exists`, () => assert.fail(`missing ${wordsFile}`));
    continue;
  }
  const words = JSON.parse(readFileSync(`${root}${wordsFile}`, 'utf8'));
  if (web) {
    PAGES[`web/${web.privacy}`] = words.privacy;
    PAGES[`web/${web.terms}`] = words.terms;
  }
  if (store && existsSync(`${root}docs/store/listing-${code}.md`)) {
    PAGES[`docs/store/listing-${code}.md`] = words.listing;
  }
}

for (const [file, words] of Object.entries(PAGES)) {
  test(`${file} describes the under-13 path`, () => {
    assert.ok(Array.isArray(words) && words.length >= 3, `${file}: needs at least three words`);
    const text = read(file).toLowerCase();
    for (const w of words) assert.ok(text.includes(w), `${file}: missing "${w}"`);
  });
}
