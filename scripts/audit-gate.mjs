#!/usr/bin/env node
// Dependency audit gate (NFR-SEC-8). Fails on any high/critical advisory that is not listed in
// audit-accepted.json with a written reason and an expiry date.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const accepted = JSON.parse(readFileSync(new URL('../audit-accepted.json', import.meta.url)));
let raw;
try {
  raw = execFileSync('npm', ['audit', '--json'], { maxBuffer: 64 * 1024 * 1024 }).toString();
} catch (e) {
  raw = e.stdout?.toString() ?? '{}'; // npm audit exits non-zero when it finds anything
}
const report = JSON.parse(raw || '{}');
const today = new Date().toISOString().slice(0, 10);
const blocking = [];
for (const [name, v] of Object.entries(report.vulnerabilities ?? {})) {
  if (!['high', 'critical'].includes(v.severity)) continue;
  const ok = accepted.accepted.find((a) => a.package === name && a.expires >= today && a.reason);
  if (!ok) blocking.push(`${name} (${v.severity})`);
}
if (blocking.length) {
  console.error('Unaccepted high/critical advisories:\n  ' + blocking.join('\n  '));
  console.error('Fix them, or add an entry with a reason and expiry to audit-accepted.json.');
  process.exit(1);
}
console.log('audit gate: no unaccepted high/critical advisories');
