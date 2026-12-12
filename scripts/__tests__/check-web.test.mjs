// Tests for scripts/check-web.mjs and the join-link code parser in web/assets/join.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  checkHtml,
  checkLanguagePage,
  checkSite,
  internalLinks,
  inlineScriptHashes,
  requiredPages,
  REQUIRED_PAGES,
} from '../check-web.mjs';
import { fileURLToPath } from 'node:url';
import { countryJson, legalPage, registryPath, tree } from './helpers/tree.mjs';
import { otherVersions } from '../../web/assets/languages.js';
import { LANGUAGES } from '../../web/assets/languages.gen.js';
import {
  codeFromLocation,
  isMobileUserAgent,
  parseRoomCode,
  playHref,
} from '../../web/assets/join.js';

const page = (body, head = '') => `<!doctype html>
<html lang="sv">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'">
<title>Bokstavsjakt</title>
${head}
</head>
<body>${body}</body>
</html>`;

const exists = (p) => ['web/index.html', 'web/styles.css', 'web/r/index.html'].includes(p);

test('checkHtml accepts a complete page with existing internal links', () => {
  const html = page(
    '<a href="r/">Gå med</a> <a href="https://play.google.com/x">Play</a>',
    '<link rel="stylesheet" href="styles.css">',
  );
  assert.deepEqual(checkHtml('web/index.html', html, exists), []);
});

test('checkHtml requires lang, title, charset, viewport and a CSP', () => {
  const bare = '<!doctype html><html><head></head><body></body></html>';
  const problems = checkHtml('web/x.html', bare, exists).join('\n');
  for (const what of ['lang', 'title', 'charset', 'viewport', 'Content-Security-Policy']) {
    assert.match(problems, new RegExp(what));
  }
});

test('checkHtml reports broken internal links', () => {
  const html = page('<a href="villkor.html">Villkor</a>');
  assert.match(checkHtml('web/index.html', html, exists).join('\n'), /villkor\.html/);
});

test('checkHtml forbids external scripts, stylesheets, fonts and images', () => {
  const html = page(
    '<img src="https://cdn.example.com/a.png">',
    '<script src="https://cdn.example.com/a.js"></script><link rel="stylesheet" href="//fonts.example.com/x.css">',
  );
  const problems = checkHtml('web/index.html', html, exists).join('\n');
  assert.match(problems, /a\.js/);
  assert.match(problems, /x\.css/);
  assert.match(problems, /a\.png/);
});

test('checkHtml requires inline scripts to be allowed by a CSP hash', () => {
  const code = 'console.log(1)';
  const hash = createHash('sha256').update(code).digest('base64');
  const ok = page(`<script>${code}</script>`).replace(
    "default-src 'self'",
    `default-src 'self'; script-src 'sha256-${hash}'`,
  );
  assert.deepEqual(checkHtml('web/index.html', ok, exists), []);
  assert.match(
    checkHtml('web/index.html', page(`<script>${code}</script>`), exists).join('\n'),
    /sha256/,
  );
  assert.deepEqual(inlineScriptHashes(`<script>${code}</script>`), [`sha256-${hash}`]);
});

test('internalLinks resolves directories to index.html and ignores anchors and schemes', () => {
  const html =
    '<a href="r/">x</a><a href="#top">y</a><a href="mailto:a@b.se">z</a><a href="bokstavsjakt://r/ABC234">w</a><a href="../integritet.html#data">v</a>';
  assert.deepEqual(internalLinks('web/r/index.html', html), [
    'web/r/r/index.html',
    'web/integritet.html',
  ]);
});

test('parseRoomCode normalises valid codes and rejects ambiguous characters', () => {
  assert.equal(parseRoomCode('kx7p2m'), 'KX7P2M');
  assert.equal(parseRoomCode(' KX7P2M '), 'KX7P2M');
  assert.equal(parseRoomCode('KX7P2'), null);
  assert.equal(parseRoomCode('KX7P2MM'), null);
  for (const bad of ['KX7P20', 'KX7P2O', 'KX7P21', 'KX7P2I', 'KX7P2L', 'KX7P2Å', 'KX-P2M']) {
    assert.equal(parseRoomCode(bad), null, bad);
  }
  assert.equal(parseRoomCode(undefined), null);
});

test('codeFromLocation reads /r/<CODE>, ?code= and #code on any base path', () => {
  assert.equal(
    codeFromLocation({ pathname: '/Bokstavsjakt/r/KX7P2M', search: '', hash: '' }),
    'KX7P2M',
  );
  assert.equal(codeFromLocation({ pathname: '/r/kx7p2m/', search: '', hash: '' }), 'KX7P2M');
  assert.equal(codeFromLocation({ pathname: '/r/', search: '?code=KX7P2M', hash: '' }), 'KX7P2M');
  assert.equal(codeFromLocation({ pathname: '/r/', search: '', hash: '#KX7P2M' }), 'KX7P2M');
  assert.equal(codeFromLocation({ pathname: '/r/', search: '?code=OOPS00', hash: '' }), null);
  assert.equal(codeFromLocation({ pathname: '/integritet', search: '', hash: '' }), null);
});

test('links into the browser game (web/play/, built by the Pages workflow) are not broken', () => {
  const html = page('<a href="../play/">Spela i webbläsaren</a><a href="../nope/">x</a>');
  const problems = checkHtml('web/r/index.html', html, exists);
  assert.deepEqual(problems, ['web/r/index.html: broken link to web/nope/index.html']);
});

test('playHref hands the code to the browser game start route as ?code= (BJ-282)', () => {
  assert.equal(playHref('KX7P2M'), '../play/?code=KX7P2M');
});

test('isMobileUserAgent: phones and tablets try the app, desktops go to the browser game', () => {
  const android =
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Mobile Safari/537.36';
  const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15';
  const desktop = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0';
  assert.equal(isMobileUserAgent(android), true);
  assert.equal(isMobileUserAgent(iphone), true);
  assert.equal(isMobileUserAgent(desktop), false);
  assert.equal(isMobileUserAgent(undefined), false);
});

test('the site has the legal pages in Swedish, English and Romanian, and they pass (BJ-360)', () => {
  for (const page of ['web/confidentialitate.html', 'web/termeni.html']) {
    assert.ok(REQUIRED_PAGES.includes(page), page);
  }
  const root = fileURLToPath(new URL('../..', import.meta.url));
  assert.deepEqual(checkSite(root), []);
});

// ── Legal pages per country, from the registry (BJ-425) ──────────────────────────────────
test('internalLinks gives forward-slash paths for a page path with Windows separators', () => {
  assert.deepEqual(internalLinks('web\\r\\index.html', '<a href="../play/">x</a>'), [
    'web/play/index.html',
  ]);
});

/** A site with English and a country `xx`; `files` overrides or adds files. */
const site = (t, files = {}) =>
  tree(t, {
    [registryPath('xx')]: countryJson('xx', 1, {
      enabled: true,
      web: { privacy: 'xx-privacy.html', terms: 'xx-terms.html' },
    }),
    'web/index.html': page(''),
    'web/r/index.html': page(''),
    'web/404.html': page(''),
    'web/.nojekyll': '',
    'web/.well-known/assetlinks.json': '[]',
    'web/assets/languages.js': '',
    'web/privacy.html': legalPage({
      lang: 'en',
      name: 'English',
      sibling: 'terms.html',
      english: null,
    }),
    'web/terms.html': legalPage({
      lang: 'en',
      name: 'English',
      kind: 'terms',
      sibling: 'privacy.html',
      english: null,
    }),
    'web/xx-privacy.html': legalPage(),
    'web/xx-terms.html': legalPage({ kind: 'terms', sibling: 'xx-privacy.html' }),
    ...files,
  });

test('requiredPages lists the legal pages of every country that has "web" in the registry', (t) => {
  const root = site(t, { [registryPath('yy')]: countryJson('yy', 2) });
  const pages = requiredPages(root);
  for (const p of [
    'web/xx-privacy.html',
    'web/xx-terms.html',
    'web/privacy.html',
    'web/terms.html',
  ])
    assert.ok(pages.includes(p), p);
  assert.equal(pages.filter((p) => /yy/.test(p)).length, 0);
  // A country that is not ready (not enabled, no pages) is fine.
  assert.deepEqual(checkSite(root), []);
});

test('checkSite reports a registered page that is missing and an enabled country without pages', (t) => {
  const root = site(t, {
    [registryPath('yy')]: countryJson('yy', 2, { enabled: true }),
    [registryPath('zz')]: countryJson('zz', 3, {
      web: { privacy: 'zz-privacy.html', terms: 'zz-terms.html' },
    }),
    'web/zz-privacy.html': legalPage({ lang: 'zz', sibling: 'zz-terms.html' }),
  });
  assert.deepEqual(checkSite(root), [
    'missing web/zz-terms.html',
    'packages/game-core/src/languages/yy.json: an enabled country needs "web" (privacy and terms pages)',
    'web/zz-privacy.html: broken link to web/zz-terms.html',
  ]);
});

test('checkLanguagePage checks language, name, the language links, the other page and the contact', () => {
  const expect = { lang: 'xx', kind: 'privacy', sibling: 'xx-terms.html', english: 'privacy.html' };
  assert.deepEqual(checkLanguagePage('web/xx-privacy.html', legalPage(), expect), []);
  const bad = legalPage({ lang: 'sv', kind: 'terms', sibling: 'other.html', english: null })
    .replace(' data-language-name="Xxish"', '')
    .replace('<script type="module" src="assets/languages.js"></script>', '')
    .replace(/mailto:/g, '');
  assert.deepEqual(checkLanguagePage('web/xx-privacy.html', bad, expect), [
    'web/xx-privacy.html: <html lang> must be "xx" (the country\'s uiLanguage)',
    'web/xx-privacy.html: <html> needs data-language-name="…" (the language\'s own name)',
    'web/xx-privacy.html: needs <nav data-versions="privacy"> for the language links',
    'web/xx-privacy.html: must load assets/languages.js as a module (fills the language links)',
    'web/xx-privacy.html: must link the English version privacy.html (shown without scripts)',
    'web/xx-privacy.html: must link xx-terms.html',
    'web/xx-privacy.html: must give the contact address mailto:info@nytta-ai.se',
  ]);
});

test('checkSite needs the two pages of a country to agree on the name of the language', (t) => {
  const root = site(t, {
    'web/xx-terms.html': legalPage({ name: 'Other', kind: 'terms', sibling: 'xx-privacy.html' }),
  });
  assert.deepEqual(checkSite(root), [
    'web/xx-terms.html: data-language-name differs from web/xx-privacy.html',
  ]);
});

test('otherVersions lists the same page in every other language, in the order of the list', () => {
  const languages = [
    { lang: 'sv', name: 'Svenska', privacy: 'integritet.html', terms: 'villkor.html' },
    { lang: 'en', name: 'English', privacy: 'privacy.html', terms: 'terms.html' },
    { lang: 'el', name: 'Ελληνικά', privacy: 'aporrito.html', terms: 'oroi.html' },
  ];
  assert.deepEqual(otherVersions(languages, 'privacy', 'sv'), [
    { lang: 'en', name: 'English', href: 'privacy.html' },
    { lang: 'el', name: 'Ελληνικά', href: 'aporrito.html' },
  ]);
  assert.deepEqual(
    otherVersions(languages, 'terms', 'el').map((v) => v.href),
    ['villkor.html', 'terms.html'],
  );
  // A page in a language the list does not have (yet) links every version; an unknown kind none.
  assert.equal(otherVersions(languages, 'privacy', 'hu').length, 3);
  assert.deepEqual(otherVersions(languages, 'imprint', 'sv'), []);
});

test('the generated language list gives the Swedish, English and Romanian pages the links they had', () => {
  // Later countries add links after these; the three first languages keep theirs.
  const first = LANGUAGES.filter((l) => ['sv', 'en', 'ro'].includes(l.lang));
  const links = (kind, own) => otherVersions(first, kind, own).map((v) => [v.name, v.href]);
  assert.deepEqual(links('privacy', 'sv'), [
    ['English', 'privacy.html'],
    ['Română', 'confidentialitate.html'],
  ]);
  assert.deepEqual(links('terms', 'en'), [
    ['Svenska', 'villkor.html'],
    ['Română', 'termeni.html'],
  ]);
  assert.deepEqual(links('privacy', 'ro'), [
    ['Svenska', 'integritet.html'],
    ['English', 'privacy.html'],
  ]);
});
