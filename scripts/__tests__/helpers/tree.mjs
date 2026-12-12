// Throw-away repository trees for the check-script tests (BJ-425): a registry with a country
// that the real repository does not have, and the files that country brings.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

/**
 * Writes `files` (repo-relative path → text) into a new temporary directory, which is removed
 * when the test `t` ends. @returns {string} the directory
 */
export function tree(t, files) {
  const root = mkdtempSync(join(tmpdir(), 'bj-tree-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), text);
  }
  return root;
}

/** Repo-relative path of a country's registry file. */
export const registryPath = (code) => `packages/game-core/src/languages/${code}.json`;

/** A registry file with the fields the scripts read; `extra` overrides them. */
export function countryJson(code, order, extra = {}) {
  return JSON.stringify({
    code,
    order,
    enabled: false,
    name: code.toUpperCase(),
    nameEn: code.toUpperCase(),
    uiLanguage: code,
    store: null,
    web: null,
    ...extra,
  });
}

/**
 * A legal page that passes `checkLanguagePage`; pass `kind: 'terms'` and the matching `sibling`
 * for a terms page, `english: null` for the English page itself.
 */
export function legalPage({
  lang = 'xx',
  name = 'Xxish',
  kind = 'privacy',
  sibling = 'xx-terms.html',
  english = `${kind}.html`,
} = {}) {
  return `<!doctype html>
<html lang="${lang}" data-language-name="${name}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'">
<title>Kubi</title>
<script type="module" src="assets/languages.js"></script>
</head>
<body>
<nav data-versions="${kind}">${english === null ? '' : `<a href="${english}" lang="en">English</a>`}</nav>
<a href="${sibling}">x</a> <a href="mailto:info@nytta-ai.se">info@nytta-ai.se</a>
</body>
</html>`;
}
