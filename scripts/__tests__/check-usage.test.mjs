// Tests for scripts/check-usage.mjs (BJ-311: free-tier alert at ≥ 70 %).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alerts, fetchUsage, formatSummary, main } from '../check-usage.mjs';

const rows = [
  { metric: 'db_size', used: '700', limit_value: '1000', percent: '70.0', alert: true },
  { metric: 'realtime_messages', used: '55', limit_value: '100', percent: '55.0', alert: false },
];
/** Collects what main() logs instead of printing it. */
const logged = [];
const quiet = {
  log: (m) => logged.push(m),
  warn: (m) => logged.push(m),
  error: (m) => logged.push(m),
};
const fakeFetch =
  (data, status = 200) =>
  async (url, init) => {
    fakeFetch.last = { url, init };
    return { ok: status < 400, status, json: async () => data };
  };

test('alerts keeps only rows at or above the threshold', () => {
  assert.deepEqual(
    alerts(rows).map((r) => r.metric),
    ['db_size'],
  );
  assert.deepEqual(alerts([]), []);
});

test('formatSummary is a Markdown table of counts only', () => {
  const s = formatSummary(rows);
  assert.match(s, /\| db_size \| 700 \| 1000 \| 70\.0 % \| ⚠/);
  assert.match(s, /\| realtime_messages \| 55 \| 100 \| 55\.0 % \| ok \|/);
  assert.match(formatSummary([]), /has not run/);
  assert.match(formatSummary([{ ...rows[0], percent: null, alert: false }]), /n\/a/);
});

test('fetchUsage calls the view with the service key and fails on HTTP errors', async () => {
  const f = fakeFetch(rows);
  assert.deepEqual(await fetchUsage('https://x.supabase.co/', 'k', f), rows);
  assert.equal(fakeFetch.last.url, 'https://x.supabase.co/rest/v1/usage_vs_limits?select=*');
  // sb_secret_ keys are not JWTs: they go only in `apikey`, never as a Bearer token (BJ-345).
  assert.deepEqual(fakeFetch.last.init.headers, { apikey: 'k' });
  await assert.rejects(fetchUsage('https://x', 'k', fakeFetch([], 401)), /HTTP 401/);
});

test('main exits 1 at ≥ threshold, 0 below it, and fails loudly without secrets', async () => {
  const env = { SUPABASE_URL: 'https://x', SUPABASE_SERVICE_ROLE_KEY: 'k' };
  assert.equal(await main(env, fakeFetch(rows), quiet), 1);
  assert.equal(await main(env, fakeFetch([rows[1]]), quiet), 0);
  assert.equal(await main({}, fakeFetch(rows), quiet), 1); // BJ-404: no silent green run
  assert.ok(logged.some((m) => /db_size at 70\.0 %/.test(m)));
  assert.ok(logged.some((m) => /::error::.*SUPABASE_SERVICE_ROLE_KEY/.test(m)));
});
