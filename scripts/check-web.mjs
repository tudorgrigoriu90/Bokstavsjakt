#!/usr/bin/env node
// Static checks for the GitHub Pages site in web/ (BJ-120, NFR-PRIV-4, FR-011). Every page must
// declare lang, charset, viewport, a title and a Content-Security-Policy; internal links must
// resolve; nothing may be loaded from another origin (no third-party scripts, fonts, styles,
// images or trackers); inline scripts must be allowed by a CSP sha256 hash. Exits 1 on problems.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { toPosix } from './lib/paths.mjs';
import { dirname, join, normalize, relative } from 'node:path';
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
    let target = normalize(join(dirname(file), url.replace(/[?#].*$/, '')));
    if (url.replace(/[?#].*$/, '').endsWith('/')) target = join(target, 'index.html');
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
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

/** Pages and files the site must have: legal pages in sv, en and ro (BJ-360). */
export const REQUIRED_PAGES = [
  'web/index.html',
  'web/integritet.html',
  'web/privacy.html',
  'web/confidentialitate.html',
  'web/villkor.html',
  'web/terms.html',
  'web/termeni.html',
  'web/r/index.html',
  'web/404.html',
  'web/.nojekyll',
  'web/.well-known/assetlinks.json',
];

/** Checks every page in web/ plus the files Pages and App Links need. */
export function checkSite(root) {
  const web = join(root, 'web');
  const exists = (p) => existsSync(join(root, p)) && statSync(join(root, p)).isFile();
  const problems = [];
  for (const required of REQUIRED_PAGES) {
    if (!exists(required)) problems.push(`missing ${required}`);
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
