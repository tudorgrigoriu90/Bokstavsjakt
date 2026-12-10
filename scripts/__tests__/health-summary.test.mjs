// Tests for scripts/health-summary.mjs (BJ-320: weekly counts-only health summary).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { formatHealth, main } from '../health-summary.mjs';

const health = [
  { metric: 'open_rooms', value: '3' },
  { metric: 'cron_failed_runs_7d', value: '0' },
  { metric: 'nickname', value: 'Hemlig' },
];
const usage = [
  { metric: 'db_size', used: '10', limit_value: '100', percent: '10.0', alert: false },
];

test('formatHealth lists known counts only and the usage table', () => {
  const md = formatHealth(health, usage, '2026-12-07');
  assert.match(md, /week to 2026-12-07/);
  assert.match(md, /\| Open rooms \(now\) \| 3 \|/);
  assert.match(md, /\| db_size \| 10 \| 100 \| 10\.0 % \| ok \|/);
  assert.doesNotMatch(md, /Hemlig|nickname/);
  assert.doesNotMatch(md, /failed: check/);
  const failing = formatHealth([{ metric: 'cron_failed_runs_7d', value: 2 }], [], '2026-12-07');
  assert.match(failing, /Failed scheduled job runs \(7 days\) \| 2 \|/);
  assert.match(failing, /Some scheduled jobs failed/);
});

test('main reads both views, writes the job summary and skips without secrets', async () => {
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);
    return { ok: true, status: 200, json: async () => (url.includes('health') ? health : usage) };
  };
  const out = [];
  const log = { log: (m) => out.push(m), warn: (m) => out.push(m), error: (m) => out.push(m) };
  const file = join(mkdtempSync(join(tmpdir(), 'bj-health-')), 'summary.md');
  const env = {
    SUPABASE_URL: 'https://x',
    SUPABASE_SERVICE_ROLE_KEY: 'k',
    GITHUB_STEP_SUMMARY: file,
  };
  assert.equal(await main(env, fetchImpl, log, new Date('2026-12-07T06:00:00Z')), 0);
  assert.deepEqual(calls.sort(), [
    'https://x/rest/v1/health_summary?select=*',
    'https://x/rest/v1/usage_vs_limits?select=*',
  ]);
  assert.match(readFileSync(file, 'utf8'), /Open rooms/);
  assert.equal(await main({}, fetchImpl, log), 1); // BJ-404: no silent green run
  assert.ok(out.some((m) => /::error::.*SUPABASE_SERVICE_ROLE_KEY/.test(m)));
  const failing = async () => ({ ok: false, status: 500, json: async () => [] });
  await assert.rejects(main(env, failing, log), /HTTP 500/);
});
