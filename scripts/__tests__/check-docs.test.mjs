// Tests for scripts/check-docs.mjs (run by `node --test` from scripts/verify.sh).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkAdr, checkWireframe, checkDesignIndex, findCompetitorNames } from '../check-docs.mjs';

const GOOD_ADR = `# ADR 0001: Something

- **Status:** Accepted
- **Date:** 2026-12-01
- **Story:** BJ-103
- **Requirements:** NFR-MAINT-4

## Context

Text.

## Decision

Text.

## Consequences

Text.

## Alternatives

| Option | Why not chosen |
| ------ | -------------- |
| Other  | Because.       |
`;

test('checkAdr accepts a complete ADR', () => {
  assert.deepEqual(checkAdr('0001-x.md', GOOD_ADR), []);
});

test('checkAdr reports a missing template heading', () => {
  const problems = checkAdr('0001-x.md', GOOD_ADR.replace('## Consequences', '## Results'));
  assert.equal(problems.length, 1);
  assert.match(problems[0], /Consequences/);
});

test('checkAdr requires Status Accepted for numbered ADRs', () => {
  const problems = checkAdr('0002-x.md', GOOD_ADR.replace('Accepted', 'Proposed'));
  assert.match(problems.join('\n'), /Status/);
});

test('checkAdr allows any status in the template itself', () => {
  assert.deepEqual(checkAdr('0000-template.md', GOOD_ADR.replace('Accepted', 'Proposed')), []);
});

test('checkAdr requires at least one rejected alternative row', () => {
  const noRows = GOOD_ADR.replace('| Other  | Because.       |\n', '');
  assert.match(checkAdr('0003-x.md', noRows).join('\n'), /alternative/);
});

test('checkAdr requires the file name number to match the title', () => {
  assert.match(checkAdr('0004-x.md', GOOD_ADR).join('\n'), /number/);
});

const GOOD_WIREFRAME = `# 08 · Answering

## Wireframe

\`\`\`text
+------+
| box  |
+------+
\`\`\`

## Copy (sv)

| Key | sv |
| --- | -- |

## States

## Accessibility

## Tokens and components
`;

test('checkWireframe accepts a complete wireframe', () => {
  assert.deepEqual(checkWireframe('08-answering.md', GOOD_WIREFRAME), []);
});

test('checkWireframe reports missing sections and a missing drawing', () => {
  const text = GOOD_WIREFRAME.replace('## States\n', '').replace(/```text[\s\S]*?```/, '');
  const problems = checkWireframe('08-answering.md', text).join('\n');
  assert.match(problems, /States/);
  assert.match(problems, /wireframe drawing/);
});

test('checkWireframe forbids upsell keys on in-game screens only', () => {
  const text = GOOD_WIREFRAME + '\n| `upsell.roomFull` | x |\n';
  assert.match(checkWireframe('08-answering.md', text).join('\n'), /upsell/);
  assert.deepEqual(checkWireframe('15-store.md', text), []);
});

test('findCompetitorNames flags competitor names case-insensitively', () => {
  assert.deepEqual(findCompetitorNames('Inspired by STOPOTS and gartic'), ['stopots', 'gartic']);
  assert.deepEqual(findCompetitorNames('Tryck STOPP när du är klar'), []);
});

test('checkDesignIndex needs 19 numbered screens, all linked from the README', () => {
  const files = Array.from({ length: 19 }, (_, i) => `${String(i + 1).padStart(2, '0')}-s.md`);
  const readme = files.map((f) => `[x](${f})`).join('\n');
  assert.deepEqual(checkDesignIndex(readme, files), []);
  assert.match(checkDesignIndex(readme, files.slice(1)).join('\n'), /19/);
  assert.match(checkDesignIndex(readme.replace('(05-s.md)', ''), files).join('\n'), /05-s\.md/);
});
