// BJ-399 (audit OPS-16): the privacy policy, the terms and the store listings describe the same
// under-13 path: free-text chat and public rooms off, statistics and crash reports always off,
// only quick phrases from others.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (p) => readFileSync(`${root}${p}`, 'utf8').replace(/\s+/g, ' ');

const PAGES = {
  'web/integritet.html': [
    'fri chatt',
    'offentliga rum',
    'statistik',
    'felrapporter',
    'snabbfraser',
  ],
  'web/villkor.html': ['fri chatt', 'offentliga rum', 'statistik', 'felrapporter', 'snabbfraser'],
  'docs/store/listing-sv.md': ['offentliga rum', 'statistik', 'snabbfraser'],
  'web/confidentialitate.html': [
    'chatul liber',
    'camerele publice',
    'statistic',
    'rapoarte',
    'fraze rapide',
  ],
  'web/termeni.html': ['chatul liber', 'camerele publice', 'statistic', 'rapoarte', 'fraze rapide'],
  'docs/store/listing-ro.md': ['camere publice', 'statistic', 'fraze rapide'],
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

for (const [file, words] of Object.entries(PAGES)) {
  test(`${file} describes the under-13 path`, () => {
    const text = read(file).toLowerCase();
    for (const w of words) assert.ok(text.includes(w), `${file}: missing "${w}"`);
  });
}
