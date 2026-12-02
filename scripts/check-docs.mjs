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
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = join(fileURLToPath(new URL('.', import.meta.url)), '..');
  const problems = checkRepo(root);
  if (problems.length > 0) {
    console.error(`check-docs: ${problems.length} problem(s)\n  ${problems.join('\n  ')}`);
    process.exit(1);
  }
  console.log('check-docs: ok');
}
