// Tests for scripts/check-web.mjs and the join-link code parser in web/assets/join.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  checkHtml,
  checkSite,
  internalLinks,
  inlineScriptHashes,
  REQUIRED_PAGES,
} from '../check-web.mjs';
import { fileURLToPath } from 'node:url';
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
