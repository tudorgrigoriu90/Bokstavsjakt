#!/usr/bin/env node
// Static checks for the GitHub Pages site in web/ (BJ-120, NFR-PRIV-4, FR-011). Every page must
// declare lang, charset, viewport, a title and a Content-Security-Policy; internal links must
// resolve; nothing may be loaded from another origin (no third-party scripts, fonts, styles,
// images or trackers); inline scripts must be allowed by a CSP sha256 hash. The legal pages of
// every country in the registry (BJ-425) must exist, declare their language, link each other
// and give the contact address. Exits 1 on problems.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { ENGLISH_PAGES, languageName, readCountries } from './gen-countries.mjs';
import { toPosix } from './lib/paths.mjs';
import { join, posix, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const EXTERNAL = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i; // scheme (https:, mailto:, bokstavsjakt:) or //host
/** Built into the site by the Pages workflow (`expo export` → _site/play/), not kept in web/. */
const GENERATED = ['web/play/'];

/** @param {string} html @returns {string[]} CSP source expressions for each inline script */
export function inlineScriptHashes(html) {
  return [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map(
    (m) =>
      `sha256-${createHash('sha256')
        .update(m[1] ?? '')
        .digest('base64')}`,
  );
}

/**
 * Internal link targets of a page, as repo-relative paths ("dir/" → "dir/index.html").
 * @param {string} file repo-relative path of the page, e.g. "web/r/index.html"
 */
export function internalLinks(file, html) {
  const out = [];
  for (const m of html.matchAll(/\b(?:href|src)="([^"]*)"/g)) {
    const url = m[1] ?? '';
    if (url === '' || url.startsWith('#') || EXTERNAL.test(url)) continue;
    // URLs and repo-relative paths use '/', also on Windows (BJ-425), so resolve with posix.
    const path = url.replace(/[?#].*$/, '');
    let target = posix.normalize(posix.join(posix.dirname(toPosix(file)), path));
    if (path.endsWith('/')) target = posix.join(target, 'index.html');
    out.push(target);
  }
  return out;
}

/**
 * @param {string} file repo-relative path @param {string} html
 * @param {(path: string) => boolean} exists
 */
export function checkHtml(file, html, exists) {
  const problems = [];
  const need = (re, what) => {
    if (!re.test(html)) problems.push(`${file}: missing ${what}`);
  };
  need(/<html[^>]*\blang="[a-z]{2}(?:-[A-Z]{2})?"/, '<html lang>');
  need(/<meta charset="utf-8"\s*\/?>/i, 'charset meta');
  need(/<meta\s+name="viewport"\s+content="[^"]*width=device-width/, 'viewport meta');
  need(/<title>[^<]+<\/title>/, 'non-empty <title>');
  const csp = /<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]*)"/.exec(html)?.[1];
  if (csp === undefined) problems.push(`${file}: missing Content-Security-Policy meta`);

  for (const m of html.matchAll(/<(script|link|img|iframe|source|audio|video)\b[^>]*>/gi)) {
    const tag = m[0];
    const url = /\b(?:src|href)="([^"]*)"/.exec(tag)?.[1] ?? '';
    const isNavigation = /^<link\b/i.test(tag) && /rel="(?:alternate|canonical)"/.test(tag);
    if (EXTERNAL.test(url) && !url.startsWith('data:') && !isNavigation) {
      problems.push(`${file}: loads a third-party resource ${url}`);
    }
  }
  for (const h of inlineScriptHashes(html)) {
    if (!csp?.includes(`'${h}'`)) problems.push(`${file}: inline script not allowed by CSP (${h})`);
  }
  for (const target of internalLinks(file, html)) {
    if (GENERATED.some((dir) => target.startsWith(dir))) continue;
    if (!exists(target)) problems.push(`${file}: broken link to ${target}`);
  }
  return problems;
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

/** Pages and files the site must have whatever the countries are. */
const FIXED_PAGES = [
  'web/index.html',
  `web/${ENGLISH_PAGES.privacy}`,
  `web/${ENGLISH_PAGES.terms}`,
  'web/r/index.html',
  'web/404.html',
  'web/.nojekyll',
  'web/.well-known/assetlinks.json',
];

/** The address every legal page gives for questions (FR-095); also in the store listings. */
export const CONTACT_EMAIL = 'info@nytta-ai.se';

const LEGAL_KINDS = /** @type {const} */ (['privacy', 'terms']);

/**
 * The legal pages of the site by language: English, then every country of the registry that
 * names its pages ("web" in `packages/game-core/src/languages/<code>.json`).
 */
function legalPages(root) {
  const sets = [{ lang: 'en', web: ENGLISH_PAGES, english: null }];
  const problems = [];
  for (const { code, uiLanguage, definition } of readCountries(root)) {
    if (definition.web)
      sets.push({ lang: uiLanguage, web: definition.web, english: ENGLISH_PAGES });
    else if (definition.enabled) {
      problems.push(
        `packages/game-core/src/languages/${code}.json: an enabled country needs "web" (privacy and terms pages)`,
      );
    }
  }
  return { sets, problems };
}

/**
 * Pages and files the site must have: the fixed ones and the legal pages of every country that
 * names them in the registry (BJ-360, BJ-425). A country with `web: null` needs none.
 * @param {string} root repository root @returns {string[]} repo-relative paths
 */
export function requiredPages(root) {
  const pages = new Set(FIXED_PAGES);
  for (const { web } of legalPages(root).sets) {
    for (const kind of LEGAL_KINDS) pages.add(`web/${web[kind]}`);
  }
  return [...pages];
}

/** The required pages of this repository. */
export const REQUIRED_PAGES = requiredPages(fileURLToPath(new URL('..', import.meta.url)));

/**
 * What a legal page must have beyond `checkHtml`, the same for every language.
 * @param {string} file repo-relative path @param {string} html
 * @param {{ lang: string, kind: 'privacy' | 'terms', sibling: string, english: string | null }} expect
 *   the country's app language, which page this is, the file name of its other legal page and
 *   of the English version of this page (null on the English page itself)
 */
export function checkLanguagePage(file, html, expect) {
  const problems = [];
  const need = (ok, what) => {
    if (!ok) problems.push(`${file}: ${what}`);
  };
  const links = (target) => html.includes(`href="${target}"`);
  need(
    new RegExp(`<html\\b[^>]*\\blang="${expect.lang}"`).test(html),
    `<html lang> must be "${expect.lang}" (the country's uiLanguage)`,
  );
  need(
    languageName(html) !== null,
    '<html> needs data-language-name="…" (the language\'s own name)',
  );
  need(
    new RegExp(`<nav\\b[^>]*\\bdata-versions="${expect.kind}"`).test(html),
    `needs <nav data-versions="${expect.kind}"> for the language links`,
  );
  need(
    /<script\b[^>]*\btype="module"[^>]*\bsrc="assets\/languages\.js"/.test(html),
    'must load assets/languages.js as a module (fills the language links)',
  );
  if (expect.english !== null) {
    need(
      links(expect.english),
      `must link the English version ${expect.english} (shown without scripts)`,
    );
  }
  need(links(expect.sibling), `must link ${expect.sibling}`);
  need(links(`mailto:${CONTACT_EMAIL}`), `must give the contact address mailto:${CONTACT_EMAIL}`);
  return problems;
}

/** Checks every page in web/ plus the files Pages and App Links need. */
export function checkSite(root) {
  const web = join(root, 'web');
  const exists = (p) => existsSync(join(root, p)) && statSync(join(root, p)).isFile();
  const problems = [];
  for (const required of requiredPages(root)) {
    if (!exists(required)) problems.push(`missing ${required}`);
  }
  const legal = legalPages(root);
  problems.push(...legal.problems);
  for (const { lang, web: pages, english } of legal.sets) {
    const names = LEGAL_KINDS.map((kind) => {
      const file = `web/${pages[kind]}`;
      if (!exists(file)) return null; // reported above as missing
      const html = readFileSync(join(root, file), 'utf8');
      const sibling = pages[kind === 'privacy' ? 'terms' : 'privacy'];
      problems.push(
        ...checkLanguagePage(file, html, { lang, kind, sibling, english: english?.[kind] ?? null }),
      );
      return languageName(html);
    });
    if (names[0] !== null && names[1] !== null && names[0] !== names[1]) {
      problems.push(`web/${pages.terms}: data-language-name differs from web/${pages.privacy}`);
    }
  }
  if (!existsSync(web)) return problems;
  for (const abs of walk(web)) {
    const file = toPosix(relative(root, abs));
    if (file.endsWith('.html'))
      problems.push(...checkHtml(file, readFileSync(abs, 'utf8'), exists));
    if (file.endsWith('.css') && /url\(\s*['"]?(?:https?:)?\/\//.test(readFileSync(abs, 'utf8'))) {
      problems.push(`${file}: loads a third-party resource from CSS`);
    }
    if (file.endsWith('.json')) {
      try {
        JSON.parse(readFileSync(abs, 'utf8'));
      } catch {
        problems.push(`${file}: invalid JSON`);
      }
    }
  }
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = join(fileURLToPath(new URL('.', import.meta.url)), '..');
  const problems = checkSite(root);
  if (problems.length > 0) {
    console.error(`check-web: ${problems.length} problem(s)\n  ${problems.join('\n  ')}`);
    process.exit(1);
  }
  console.log('check-web: ok');
}
