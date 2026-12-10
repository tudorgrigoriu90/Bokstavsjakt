// BJ-395 (audit MAINT-1): the quality gate passes on a Windows checkout.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { toPosix } from '../lib/paths.mjs';
import { checkAdr } from '../check-docs.mjs';
import { parseMatrix } from '../check-backlog.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));

test('.gitattributes checks text out with LF everywhere', () => {
  const attrs = readFileSync(`${root}.gitattributes`, 'utf8');
  assert.match(attrs, /^\* text=auto eol=lf$/m);
  assert.match(attrs, /^\*\.png binary$/m);
});

test('toPosix turns Windows separators into the forward slashes the checks compare', () => {
  assert.equal(toPosix('app\\src\\screens\\Home.tsx'), 'app/src/screens/Home.tsx');
  assert.equal(toPosix('packages/protocol/package.json'), 'packages/protocol/package.json');
});

test('check parsers accept CRLF text', () => {
  const adr = [
    '# ADR 0042: Example',
    '## Context',
    'x',
    '## Decision',
    'y',
    '## Consequences',
    'z',
    '## Alternatives',
    'w',
  ];
  assert.deepEqual(
    checkAdr('0042-example.md', adr.join('\r\n')),
    checkAdr('0042-example.md', adr.join('\n')),
  );
  const backlog = '## Traceability matrix\r\n\r\n| FR-001 | Thing | BJ-1 |\r\n';
  assert.deepEqual([...parseMatrix(backlog)], [['FR-001', ['BJ-1']]]);
});
