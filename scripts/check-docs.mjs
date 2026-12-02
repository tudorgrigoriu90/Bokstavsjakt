#!/usr/bin/env node
// Documentation checks (DOCS track). Pure check functions are exported for
// scripts/check-docs.test.mjs; running the file checks the repository and exits 1 on problems.
//   * ADRs (BJ-103, NFR-MAINT-4): template headings, Status Accepted, ≥ 1 rejected alternative.
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ADR_HEADINGS = ['## Context', '## Decision', '## Consequences', '## Alternatives'];

/** @param {string} name file name, e.g. "0001-stack.md" @param {string} text */
export function checkAdr(name, text) {
  const problems = [];
  const lines = text.split('\n');
  const isTemplate = name === '0000-template.md';
  if (!/^# ADR /.test(lines[0] ?? '')) problems.push(`${name}: first line must be "# ADR NNNN: …"`);
  for (const h of ADR_HEADINGS) {
    if (!lines.includes(h)) problems.push(`${name}: missing heading "${h}"`);
  }
  for (const field of ['Status', 'Date', 'Story', 'Requirements']) {
    if (!text.includes(`- **${field}:**`)) problems.push(`${name}: missing "- **${field}:**" line`);
  }
  if (isTemplate) return problems;

  const num = name.slice(0, 4);
  if (!(lines[0] ?? '').startsWith(`# ADR ${num}:`)) {
    problems.push(`${name}: title number must match the file number ${num}`);
  }
  if (!/^- \*\*Status:\*\* Accepted\b/m.test(text)) {
    problems.push(`${name}: Status must be "Accepted"`);
  }
  const alt = text.split('## Alternatives')[1] ?? '';
  const rows = alt
    .split('\n')
    .filter((l) => l.startsWith('|'))
    .slice(2); // header + separator
  if (rows.length < 1) problems.push(`${name}: list at least one rejected alternative`);
  return problems;
}

// PRD §1.1: no competitor names in our design, copy or store texts.
const COMPETITOR_NAMES = ['stopots', 'gartic', 'fanatee', 'onmobio', 'letter rush', 'modex'];

/** @param {string} text @returns {string[]} the competitor names found (lower case) */
export function findCompetitorNames(text) {
  const lower = text.toLowerCase();
  return COMPETITOR_NAMES.filter((n) => lower.includes(n));
}

const WIREFRAME_SECTIONS = [
  '## Wireframe',
  '## Copy (sv)',
  '## States',
  '## Accessibility',
  '## Tokens and components',
];
// BJ-122 AC3 / FR-124 / OQ-25: no upsell from the letter reveal to the podium.
const IN_GAME_SCREENS = new Set(['07', '08', '09', '10', '11', '12']);

/** @param {string} name e.g. "08-answering.md" @param {string} text */
export function checkWireframe(name, text) {
  const problems = [];
  const lines = text.split('\n');
  for (const s of WIREFRAME_SECTIONS) {
    if (!lines.includes(s)) problems.push(`${name}: missing section "${s}"`);
  }
  if (!/```text\n[\s\S]*?\+[-=]+\+[\s\S]*?```/.test(text)) {
    problems.push(`${name}: needs a wireframe drawing in a \`\`\`text block`);
  }
  if (IN_GAME_SCREENS.has(name.slice(0, 2)) && /`upsell\./.test(text)) {
    problems.push(`${name}: in-game screens must not use upsell.* keys (FR-124)`);
  }
  return problems;
}

/** @param {string} readme docs/design/README.md @param {string[]} files files in docs/design */
export function checkDesignIndex(readme, files) {
  const problems = [];
  const screens = files.filter((f) => /^\d{2}-.+\.md$/.test(f));
  if (screens.length !== 19) {
    problems.push(`docs/design: expected 19 screen files (PRD §9.3), found ${screens.length}`);
  }
  for (const f of screens) {
    if (!readme.includes(`(${f})`)) problems.push(`docs/design/README.md: does not link ${f}`);
  }
  return problems;
}

/** @param {string} dir @param {RegExp} pattern */
function listFiles(dir, pattern) {
  return existsSync(dir)
    ? readdirSync(dir)
        .filter((n) => pattern.test(n))
        .sort()
    : [];
}

// ── Design tokens (BJ-123, NFR-ACC-2) ────────────────────────────────────────────────────
const HEX = /^#[0-9A-Fa-f]{6}$/;

/** WCAG 2.1 relative luminance of a #RRGGBB colour. */
function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio of two #RRGGBB colours (order does not matter). */
export function contrastRatio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Checks docs/design/tokens.json: both themes define the same colours as #RRGGBB, and every
 * declared contrast pair meets its minimum in both themes.
 */
export function checkTokens(tokens) {
  const problems = [];
  const themes = Object.entries(tokens.color);
  const names = new Set(themes.flatMap(([, c]) => Object.keys(c)));
  for (const [theme, colours] of themes) {
    for (const n of names) {
      if (!(n in colours)) problems.push(`tokens: ${theme}.${n} is missing`);
      else if (!HEX.test(colours[n])) problems.push(`tokens: ${theme}.${n} is not #RRGGBB`);
    }
  }
  for (const { fg, bg, min } of tokens.contrastPairs) {
    for (const [theme, colours] of themes) {
      const [f, b] = [colours[fg], colours[bg]];
      if (f === undefined || b === undefined) {
        problems.push(`tokens: pair ${fg}/${bg} names an unknown token in ${theme}`);
      } else if (HEX.test(f) && HEX.test(b) && contrastRatio(f, b) < min) {
        const r = contrastRatio(f, b).toFixed(2);
        problems.push(`tokens ${theme}: ${fg} on ${bg} is ${r}:1, needs ${min}:1`);
      }
    }
  }
  return problems;
}

/** The contrast table embedded in docs/design/dark-theme.md (one row per pair). */
export function contrastTable(tokens) {
  const { light, dark } = tokens.color;
  const ratio = (c, p) => contrastRatio(c[p.fg], c[p.bg]);
  const rows = tokens.contrastPairs.map((p) => {
    const [l, d] = [ratio(light, p), ratio(dark, p)];
    const ok = l >= p.min && d >= p.min ? '✓' : '✗';
    return `| ${p.use} | \`${p.fg}\` on \`${p.bg}\` | ${p.min} | ${l.toFixed(2)} | ${d.toFixed(2)} | ${ok} |`;
  });
  return [
    '| Use | Pair | Min | Light | Dark | Pass |',
    '| --- | ---- | --- | ----- | ---- | ---- |',
    ...rows,
  ].join('\n');
}

/** Runs every check against the repository rooted at `root`. */
export function checkRepo(root) {
  const problems = [];
  const read = (p) => readFileSync(join(root, p), 'utf8');

  for (const name of listFiles(join(root, 'docs/adr'), /^\d{4}-.+\.md$/)) {
    problems.push(...checkAdr(name, read(`docs/adr/${name}`)));
  }

  const designFiles = listFiles(join(root, 'docs/design'), /\.md$/);
  if (designFiles.length > 0) {
    const readme = designFiles.includes('README.md') ? read('docs/design/README.md') : '';
    problems.push(...checkDesignIndex(readme, designFiles));
    for (const f of designFiles) {
      const text = read(`docs/design/${f}`);
      if (/^\d{2}-/.test(f)) problems.push(...checkWireframe(f, text));
      for (const n of findCompetitorNames(text)) problems.push(`docs/design/${f}: mentions "${n}"`);
    }
  }

  if (existsSync(join(root, 'docs/design/tokens.json'))) {
    const tokens = JSON.parse(read('docs/design/tokens.json'));
    problems.push(...checkTokens(tokens));
    const doc = existsSync(join(root, 'docs/design/dark-theme.md'))
      ? read('docs/design/dark-theme.md')
      : '';
    if (!doc.includes(contrastTable(tokens))) {
      problems.push(
        'docs/design/dark-theme.md: contrast table is stale; paste the output of ' +
          '`node scripts/check-docs.mjs --contrast-table`',
      );
    }
  }
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = join(fileURLToPath(new URL('.', import.meta.url)), '..');
  if (process.argv[2] === '--contrast-table') {
    const tokens = JSON.parse(readFileSync(join(root, 'docs/design/tokens.json'), 'utf8'));
    console.log(contrastTable(tokens));
    process.exit(0);
  }
  const problems = checkRepo(root);
  if (problems.length > 0) {
    console.error(`check-docs: ${problems.length} problem(s)\n  ${problems.join('\n  ')}`);
    process.exit(1);
  }
  console.log('check-docs: ok');
}
