// BJ-394 (audit OPS-1, OPS-2): every commit on main gets a CI verdict, and the web game is only
// published from a commit whose CI run succeeded.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (name) => readFileSync(`${root}.github/workflows/${name}`, 'utf8');

test('CI on main never cancels a superseded run', () => {
  const ci = read('ci.yml');
  assert.doesNotMatch(ci, /cancel-in-progress:\s*true/);
  assert.match(ci, /cancel-in-progress:\s*\$\{\{\s*github\.ref != 'refs\/heads\/main'\s*\}\}/);
});

test("Pages deploys only after a successful CI run, from that run's commit", () => {
  const pages = read('pages.yml');
  assert.match(
    pages,
    /workflow_run:\s*\n\s*workflows:\s*\[CI\]\s*\n\s*types:\s*\[completed\]\s*\n\s*branches:\s*\[main\]/,
  );
  assert.match(pages, /github\.event\.workflow_run\.conclusion == 'success'/);
  assert.match(
    pages,
    /ref:\s*\$\{\{\s*github\.event\.workflow_run\.head_sha\s*\|\|\s*github\.sha\s*\}\}/,
  );
  // No direct push trigger: that would publish before CI has a verdict.
  assert.doesNotMatch(pages, /^\s{2}push:/m);
});

test('the browser game serves its Google sign-in return page (BJ-448)', () => {
  const pages = read('pages.yml');
  // Pages has no SPA rewrites: /play/auth-callback/ needs its own copy of the game's index.html,
  // because the 404 fallback would drop the ?code= that finishes the sign-in.
  assert.match(pages, /cp _site\/play\/index\.html _site\/play\/auth-callback\/index\.html/);
});
