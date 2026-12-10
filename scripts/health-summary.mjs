// BJ-320 / NFR-OBS-3: weekly health summary as a GitHub Actions job summary (no paid service).
// Reads the counts-only views `health_summary` and `usage_vs_limits` with the service-role key
// from GitHub secrets. Only counts are printed: the views carry no ids, nicknames or content.
//
//   SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… node scripts/health-summary.mjs
import { appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { formatSummary } from './check-usage.mjs';

const LABELS = {
  open_rooms: 'Open rooms (now)',
  rooms_created_7d: 'Rooms created (7 days)',
  games_started_7d: 'Games started (7 days)',
  rounds_completed_7d: 'Rounds completed (7 days)',
  open_reports: 'Open moderation reports',
  cron_runs_7d: 'Scheduled job runs (7 days)',
  cron_failed_runs_7d: 'Failed scheduled job runs (7 days)',
};

/** Markdown for the job summary; rows with an unknown metric are dropped (counts only). */
export function formatHealth(
  /** @type {{ metric: string, value: number|string }[]} */ health,
  /** @type {import('./check-usage.mjs').UsageRow[]} */ usage,
  /** @type {string} */ date,
) {
  const lines = [
    `## Bokstavsjakt health, week to ${date}`,
    '',
    '| Metric | Count |',
    '| --- | ---: |',
  ];
  for (const r of health) {
    const label = LABELS[/** @type {keyof typeof LABELS} */ (r.metric)];
    if (label) lines.push(`| ${label} | ${Number(r.value)} |`);
  }
  const failed = health.find((r) => r.metric === 'cron_failed_runs_7d');
  if (failed && Number(failed.value) > 0) {
    lines.push('', '⚠ Some scheduled jobs failed: check `cron.job_run_details` in the dashboard.');
  }
  lines.push('', '### Free-tier usage', '', formatSummary(usage));
  return `${lines.join('\n')}\n`;
}

async function get(url, key, view, fetchImpl) {
  const res = await fetchImpl(`${url.replace(/\/$/, '')}/rest/v1/${view}?select=*`, {
    headers: { apikey: key },
  });
  if (!res.ok) throw new Error(`${view}: HTTP ${res.status}`);
  return res.json();
}

/** Builds and posts the summary; returns the exit code. */
export async function main(env = process.env, fetchImpl = fetch, log = console, now = new Date()) {
  const url = env['SUPABASE_URL'];
  const key = env['SUPABASE_SERVICE_ROLE_KEY'];
  if (!url || !key) {
    // BJ-404: a monitoring job without its secrets must go red, not pass silently.
    log.error(
      '::error::health-summary: SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are not set (repository secrets); nothing was checked',
    );
    return 1;
  }
  const [health, usage] = await Promise.all([
    get(url, key, 'health_summary', fetchImpl),
    get(url, key, 'usage_vs_limits', fetchImpl),
  ]);
  const md = formatHealth(health, usage, now.toISOString().slice(0, 10));
  log.log(md);
  if (env['GITHUB_STEP_SUMMARY']) appendFileSync(env['GITHUB_STEP_SUMMARY'], md);
  return 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exit(await main());
}
