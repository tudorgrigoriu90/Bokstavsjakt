#!/usr/bin/env node
// Dependency audit gate (NFR-SEC-8). Fails on any high/critical advisory that is not listed in
// audit-accepted.json with a written reason and an unexpired date.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Names (with severity) of high/critical advisories not covered by a valid acceptance. */
export function blockingAdvisories(report, accepted, today) {
  // Fail closed (BJ-396): a run that produced no real report (network error, npm error JSON)
  // must not look clean.
  if (!report || typeof report !== 'object' || !report.metadata?.vulnerabilities) {
    return ['npm audit gave no report (metadata missing)'];
  }
  const blocking = [];
  for (const [name, v] of Object.entries(report.vulnerabilities ?? {})) {
    if (!['high', 'critical'].includes(v.severity)) continue;
    const ok = accepted.find((a) => a.package === name && a.reason && a.expires >= today);
    if (!ok) blocking.push(`${name} (${v.severity})`);
  }
  return blocking;
}

function main() {
  const accepted = JSON.parse(readFileSync(new URL('../audit-accepted.json', import.meta.url)));
  let raw;
  try {
    raw = execFileSync('npm', ['audit', '--json'], { maxBuffer: 64 * 1024 * 1024 }).toString();
  } catch (e) {
    raw = e.stdout?.toString() ?? '{}'; // npm audit exits non-zero when it finds anything
  }
  const today = new Date().toISOString().slice(0, 10);
  let report;
  try {
    report = JSON.parse(raw || 'null');
  } catch {
    report = null;
  }
  const blocking = blockingAdvisories(report, accepted.accepted, today);
  if (blocking.length) {
    console.error('Unaccepted high/critical advisories:\n  ' + blocking.join('\n  '));
    console.error('Fix them, or add an entry with a reason and expiry to audit-accepted.json.');
    process.exit(1);
  }
  console.log('audit gate: no unaccepted high/critical advisories');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
