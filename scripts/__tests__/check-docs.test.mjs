// Tests for scripts/check-docs.mjs (run by `node --test` from scripts/verify.sh).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkAdr } from '../check-docs.mjs';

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
