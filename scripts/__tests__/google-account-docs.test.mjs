// BJ-447 (P15, FR-004, OQ-73): before the googleLinking flag is turned on, every privacy page says
// what an optional Google account stores, how long and that Google is the sign-in provider.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (p) => readFileSync(`${root}${p}`, 'utf8').replace(/\s+/g, ' ').toLowerCase();

const PAGES = {
  'web/integritet.html': ['google-konto', 'e-postadress', 'frivillig', 'inloggning med google'],
  'web/confidentialitate.html': [
    'contul google',
    'adresa de e-mail',
    'opțional',
    'autentificarea cu google',
  ],
  'web/privacy.html': ['google account', 'e-mail address', 'optional', 'sign-in with google'],
};

for (const [file, words] of Object.entries(PAGES)) {
  test(`${file} describes the optional Google account (P15)`, () => {
    const text = read(file);
    for (const w of words) assert.ok(text.includes(w), `${file}: missing "${w}"`);
    assert.match(text, /id="google"/, `${file}: needs a #google anchor for the in-app link`);
  });
}
