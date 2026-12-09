// BJ-346: the secret scan also checks staged files (pre-commit hook) and every commit of the
// history (weekly CI job). Planted secrets are assembled at runtime so this file passes the scan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  notAllowed,
  parseAllowList,
  parseHistory,
  scanHistory,
  scanStaged,
} from '../check-secrets.mjs';

const SECRET = 'sb_' + 'secret_abcdefghijkl';

function repo() {
  const dir = mkdtempSync(join(tmpdir(), 'bj346-'));
  const git = (...args) => execFileSync('git', args, { cwd: dir }).toString();
  git('init', '-q');
  git('config', 'user.email', 'test@example.invalid');
  git('config', 'user.name', 'Test');
  git('config', 'commit.gpgsign', 'false');
  return { dir, git, done: () => rmSync(dir, { recursive: true, force: true }) };
}

test('staged mode scans what is about to be committed, not the working tree', () => {
  const { dir, git, done } = repo();
  try {
    writeFileSync(join(dir, 'ok.ts'), 'export const a = 1;\n');
    git('add', 'ok.ts');
    assert.deepEqual(scanStaged(dir), []);

    writeFileSync(join(dir, 'bad.ts'), `const k = "${SECRET}";\n`);
    git('add', 'bad.ts');
    assert.deepEqual(scanStaged(dir), ['bad.ts:1  Supabase secret key']);

    // Fixed in the working tree but not re-staged: the staged copy still holds the secret.
    writeFileSync(join(dir, 'bad.ts'), 'const k = process.env.K;\n');
    assert.deepEqual(scanStaged(dir), ['bad.ts:1  Supabase secret key']);
    git('add', 'bad.ts');
    assert.deepEqual(scanStaged(dir), []);

    writeFileSync(join(dir, '.env.local'), 'X=1\n');
    git('add', '-f', '.env.local');
    assert.deepEqual(scanStaged(dir), ['.env.local  env file (must not be committed)']);
  } finally {
    done();
  }
});

test('history mode finds a secret that was committed and later removed', () => {
  const { dir, git, done } = repo();
  try {
    writeFileSync(join(dir, 'a.ts'), 'export const a = 1;\n');
    git('add', '.');
    git('commit', '-qm', 'clean');
    assert.deepEqual(scanHistory(dir), []);

    writeFileSync(join(dir, 'a.ts'), `export const a = "${SECRET}";\n`);
    writeFileSync(join(dir, 'release.keystore'), 'binary-ish');
    git('add', '.');
    git('commit', '-qm', 'oops');
    const sha = git('rev-parse', '--short=10', 'HEAD').trim();
    git('rm', '-q', 'release.keystore');
    writeFileSync(join(dir, 'a.ts'), 'export const a = 1;\n');
    git('add', '.');
    git('commit', '-qm', 'remove');

    assert.deepEqual(scanHistory(dir).sort(), [
      `${sha} a.ts:1  Supabase secret key`,
      `${sha} release.keystore  Android keystore (must not be committed)`,
    ]);
  } finally {
    done();
  }
});

test('the history parser only checks added lines and honours the opt-out marker', () => {
  const log = [
    'commit 1234567890abcdef',
    'diff --git a/x.ts b/x.ts',
    '--- a/x.ts',
    '+++ b/x.ts',
    '@@ -1 +1 @@',
    `-const old = "${SECRET}";`,
    `+const fixture = "${SECRET}"; // secret-scan:allow test fixture`,
    '+const fine = 1;',
  ].join('\n');
  assert.deepEqual(parseHistory(log), []);
});

test('reviewed history findings can be allowed with a reason, and only exactly', () => {
  const allow = parseAllowList(
    [
      '# comment',
      'abc a.ts:1  Supabase secret key  # fake fixture',
      'abc b.ts:2  Supabase secret key', // no reason: ignored
    ].join('\n'),
  );
  assert.deepEqual(
    notAllowed(['abc a.ts:1  Supabase secret key', 'abc b.ts:2  Supabase secret key'], allow),
    ['abc b.ts:2  Supabase secret key'],
  );
});
