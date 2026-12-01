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

/** Runs every check against the repository rooted at `root`. */
export function checkRepo(root) {
  const problems = [];
  const adrDir = join(root, 'docs/adr');
  if (existsSync(adrDir)) {
    for (const name of readdirSync(adrDir)
      .filter((n) => /^\d{4}-.+\.md$/.test(n))
      .sort()) {
      problems.push(...checkAdr(name, readFileSync(join(adrDir, name), 'utf8')));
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
