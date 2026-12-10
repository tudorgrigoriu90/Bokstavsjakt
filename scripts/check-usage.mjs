// BJ-311 / NFR-SCALE-3: free-tier usage alert. Reads the `usage_vs_limits` view (supabase/
// migrations/*_bj_usage.sql) through PostgREST with the service-role key from GitHub secrets
// (never committed) and fails when any limit is at or above its alert threshold. GitHub
// e-mails the owner on a failed scheduled run (.github/workflows/usage.yml).
//
//   SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… node scripts/check-usage.mjs
import { appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * @typedef {{ metric: string, used: number|string, limit_value: number|string,
 *   percent: number|string|null, alert: boolean }} UsageRow
 */

/** Rows at or above the alert threshold. */
export function alerts(/** @type {UsageRow[]} */ rows) {
  return rows.filter((r) => r.alert === true);
}

/** A Markdown table of the rows, for the job summary and the log. */
export function formatSummary(/** @type {UsageRow[]} */ rows) {
  if (rows.length === 0) return 'No usage row yet (the daily usage job has not run).\n';
  const lines = ['| Limit | Used | Free tier | % | |', '| --- | ---: | ---: | ---: | --- |'];
  for (const r of rows) {
    const pct = r.percent === null ? 'n/a' : `${Number(r.percent).toFixed(1)} %`;
    lines.push(
      `| ${r.metric} | ${Number(r.used)} | ${Number(r.limit_value)} | ${pct} | ${r.alert ? '⚠ ≥ threshold' : 'ok'} |`,
    );
  }
  return `${lines.join('\n')}\n`;
}

/** Fetches the view; `fetchImpl` is injectable for tests. */
/** Sends the key in `apikey` only: `sb_secret_` keys are not JWTs and fail as a Bearer token. */
export async function fetchUsage(url, key, fetchImpl = fetch) {
  const res = await fetchImpl(`${url.replace(/\/$/, '')}/rest/v1/usage_vs_limits?select=*`, {
    headers: { apikey: key },
  });
  if (!res.ok) throw new Error(`usage_vs_limits: HTTP ${res.status}`);
  return /** @type {Promise<UsageRow[]>} */ (res.json());
}

/** Runs the check; returns the exit code. */
export async function main(env = process.env, fetchImpl = fetch, log = console) {
  const url = env['SUPABASE_URL'];
  const key = env['SUPABASE_SERVICE_ROLE_KEY'];
  if (!url || !key) {
    // BJ-404: a monitoring job without its secrets must go red, not pass silently.
    log.error(
      '::error::check-usage: SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are not set (repository secrets); nothing was checked',
    );
    return 1;
  }
  const rows = await fetchUsage(url, key, fetchImpl);
  const summary = formatSummary(rows);
  log.log(summary);
  if (env['GITHUB_STEP_SUMMARY']) {
    appendFileSync(env['GITHUB_STEP_SUMMARY'], `## Free-tier usage\n\n${summary}`);
  }
  const over = alerts(rows);
  if (over.length > 0) {
    log.error(
      `check-usage: ${over.map((r) => `${r.metric} at ${r.percent} %`).join(', ')} — ` +
        'see docs/COSTS.md (upgrade trigger) and docs/CAPACITY.md',
    );
    return 1;
  }
  return 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exit(await main());
}
